import { prisma } from '@/lib/prisma/client';
import { saveFacebookLead } from './facebook-delivery';
import {
  facebookFormIds, facebookId, graphErrorDetails, importPayload, readFacebookForm, readFacebookLeadPage,
} from './facebook-graph';
import type { FacebookSettings } from './facebook-graph';

const MINUTE = 60_000;
const LOOKBACK = 30 * MINUTE;
const OVERLAP = 10 * MINUTE;

type FormSyncResult = {
  formId: string;
  added: number;
  sent: number;
  existing: number;
  needsAttention: number;
  error?: ReturnType<typeof graphErrorDetails>;
};

async function syncForm(settings: FacebookSettings, formId: string, now: number): Promise<FormSyncResult> {
  const result: FormSyncResult = { formId, added: 0, sent: 0, existing: 0, needsAttention: 0 };
  const key = `facebookSync:${settings.facebookAppId}:${settings.facebookPageId}:${formId}`;
  try {
    const initial = new Date(now - LOOKBACK).toISOString();
    const checkpoint = await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: initial },
      update: {},
      select: { value: true, createdAt: true },
    });
    // Keep the initial lower bound fixed and revisit a small window for delayed Meta results.
    const previous = Date.parse(checkpoint.value);
    const start = Math.max(checkpoint.createdAt.getTime() - LOOKBACK, previous - OVERLAP);
    const end = Math.min(now, previous + LOOKBACK);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return result;

    let after = '';
    let formName: string | undefined;
    do {
      const batch = await readFacebookLeadPage(settings, formId, start, end, after, false);
      if (batch.leads.length && formName === undefined) {
        formName = (await readFacebookForm(settings, formId).catch(() => null))?.name ?? '';
      }
      for (const lead of batch.leads) {
        const id = facebookId(lead.id);
        if (!id || (lead.form_id && facebookId(lead.form_id) !== formId)) {
          result.needsAttention++;
          continue;
        }
        const saved = await saveFacebookLead(importPayload(settings.facebookPageId, formId, lead), id, { formName });
        if (saved.outcome === 'existing') result.existing++;
        else if (saved.status === 'sent') {
          result.added++;
          result.sent++;
        } else {
          if (saved.id) result.added++;
          result.needsAttention++;
        }
      }
      after = batch.after;
    } while (after);

    // A retry after a failed page starts at the last completed window. Facebook lead IDs
    // stay unique when a retry, a concurrent scheduled run, or a webhook sees the same lead.
    await prisma.appSetting.updateMany({
      where: { key, value: checkpoint.value },
      data: { value: new Date(end).toISOString() },
    });
    return result;
  } catch (error) {
    return { ...result, error: graphErrorDetails(error) };
  }
}

export async function syncFacebookLeads(settings: FacebookSettings) {
  const formIds = facebookFormIds(settings.facebookFormIds);
  if (!facebookId(settings.facebookPageId) || !settings.facebookAccessToken) {
    return { error: 'יש לשמור Page ID ו־Access Token.' } as const;
  }
  if (!formIds.length || formIds.some(id => !facebookId(id))) {
    return { error: 'יש לשמור מזהי טפסים תקינים לפני סנכרון לידים.' } as const;
  }

  const now = Date.now();
  const forms = await Promise.all(formIds.map(id => syncForm(settings, id, now)));
  const totals = forms.reduce((sum, form) => ({
    added: sum.added + form.added,
    sent: sum.sent + form.sent,
    existing: sum.existing + form.existing,
    needsAttention: sum.needsAttention + form.needsAttention,
  }), { added: 0, sent: 0, existing: 0, needsAttention: 0 });
  return { forms, totals };
}
