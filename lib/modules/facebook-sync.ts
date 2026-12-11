import { prisma } from '@/lib/prisma/client';
import { saveFacebookLead } from './facebook-delivery';
import {
  facebookFormIds, facebookId, graphErrorDetails, importPayload, readFacebookForm, readFacebookLeadPage,
} from './facebook-graph';
import type { FacebookSettings } from './facebook-graph';

const MINUTE = 60_000;
const LOOKBACK = 30 * MINUTE;
const OVERLAP = 10 * MINUTE;
const RECOVERY_LOOKBACK = 24 * 60 * MINUTE;

type FormSyncResult = {
  formId: string;
  checkedFrom?: string;
  checkedUntil?: string;
  found: number;
  pendingExisting: number;
  added: number;
  sent: number;
  existing: number;
  needsAttention: number;
  error?: ReturnType<typeof graphErrorDetails>;
};

async function syncForm(settings: FacebookSettings, formId: string, now: number, recover: boolean): Promise<FormSyncResult> {
  const result: FormSyncResult = { formId, found: 0, pendingExisting: 0, added: 0, sent: 0, existing: 0, needsAttention: 0 };
  const key = `facebookSync:${settings.facebookAppId}:${settings.facebookPageId}:${formId}`;
  try {
    const initial = new Date(now - LOOKBACK).toISOString();
    const checkpoint = recover ? null : await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: initial },
      update: {},
      select: { value: true, createdAt: true },
    });
    // Revisiting a small window catches delayed results from scheduled runs.
    const previous = checkpoint ? Date.parse(checkpoint.value) : now - RECOVERY_LOOKBACK;
    const start = checkpoint
      ? Math.min(previous, Math.max(checkpoint.createdAt.getTime() - LOOKBACK, previous - OVERLAP))
      : previous;
    const end = checkpoint ? Math.min(now, previous + LOOKBACK) : now;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return result;
    result.checkedFrom = new Date(start).toISOString();
    result.checkedUntil = new Date(end).toISOString();

    let after = '';
    let formName: string | undefined;
    do {
      const batch = await readFacebookLeadPage(settings, formId, start, end, after, false);
      result.found += batch.leads.length;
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
        if (saved.outcome === 'existing') {
          result.existing++;
          if (saved.status === 'pending') result.pendingExisting++;
        } else if (saved.status === 'sent') {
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
    if (checkpoint) await prisma.appSetting.updateMany({
      where: { key, value: checkpoint.value },
      data: { value: new Date(end).toISOString() },
    });
    return result;
  } catch (error) {
    return { ...result, error: graphErrorDetails(error) };
  }
}

export async function syncFacebookLeads(settings: FacebookSettings, recover = false) {
  const formIds = facebookFormIds(settings.facebookFormIds);
  if (!facebookId(settings.facebookPageId) || !settings.facebookAccessToken) {
    return { error: 'יש לשמור Page ID ו־Access Token.' } as const;
  }
  if (!formIds.length || formIds.some(id => !facebookId(id))) {
    return { error: 'יש לשמור מזהי טפסים תקינים לפני סנכרון לידים.' } as const;
  }

  const now = Date.now();
  const forms = await Promise.all(formIds.map(id => syncForm(settings, id, now, recover)));
  const totals = forms.reduce((sum, form) => ({
    found: sum.found + form.found,
    pendingExisting: sum.pendingExisting + form.pendingExisting,
    added: sum.added + form.added,
    sent: sum.sent + form.sent,
    existing: sum.existing + form.existing,
    needsAttention: sum.needsAttention + form.needsAttention,
  }), { found: 0, pendingExisting: 0, added: 0, sent: 0, existing: 0, needsAttention: 0 });
  return { forms, totals };
}
