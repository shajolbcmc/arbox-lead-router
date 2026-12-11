import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSetting, getSettings } from '@/lib/modules/settings-service';
import {
  facebookFormIds, facebookId, graphErrorDetails, readFacebookForm, readFacebookLead,
} from '@/lib/modules/facebook-graph';
import { recordFacebookDelivery, saveFacebookLead } from '@/lib/modules/facebook-delivery';
import type { FacebookDelivery } from '@/lib/modules/facebook-delivery';
import { safeLogger } from '@/lib/modules/safe-logger';
import type { FacebookWebhookPayload } from '@/lib/types';

export const runtime = 'nodejs';

function equal(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const token = await getSetting('facebookVerifyToken');
  if (!token) return new NextResponse('Verify token not configured', { status: 500 });

  if (params.get('hub.mode') === 'subscribe' && equal(token, params.get('hub.verify_token') ?? '')) {
    return new NextResponse(params.get('hub.challenge'), {
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    const settings = await getSettings();
    const secret = settings.facebookAppSecret;
    if (settings.facebookAccessToken && !secret) {
      console.warn('[facebook-webhook] POST rejected: App Secret is missing');
      return NextResponse.json({ error: 'App Secret not configured' }, { status: 503 });
    }
    if (secret) {
      const expected = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
      if (!equal(expected, request.headers.get('x-hub-signature-256') ?? '')) {
        console.warn('[facebook-webhook] POST rejected: signature failed');
        return NextResponse.json({ error: 'Invalid Facebook signature' }, { status: 401 });
      }
    }

    let payload: FacebookWebhookPayload;
    try {
      payload = JSON.parse(raw, (key, value: unknown, context?: { source: string }) => {
        const numericId = typeof value === 'number' && (key === 'id' || key.endsWith('_id'));
        return numericId && context?.source ? context.source : value;
      });
    } catch {
      console.warn('[facebook-webhook] POST rejected: malformed JSON');
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    if (payload?.object !== 'page' || !Array.isArray(payload.entry)) {
      console.info('[facebook-webhook] POST ignored: no Page entries');
      return NextResponse.json({ received: true, processed: 0 });
    }

    const forms = facebookFormIds(settings.facebookFormIds);
    const formNames = new Map<string, string>();
    let processed = 0;
    let ignored = 0;
    let retry = false;

    for (const entry of payload.entry) {
      if (!Array.isArray(entry?.changes)) continue;
      for (const change of entry.changes) {
        if (change?.field !== 'leadgen' || !change.value) continue;
        const value = change.value;
        const pageId = facebookId(value.page_id) || facebookId(entry.id);
        if (!pageId || (settings.facebookPageId && settings.facebookPageId !== pageId)) {
          ignored++;
          continue;
        }
        const formId = facebookId(value.form_id);
        const leadId = facebookId(value.leadgen_id);
        const event: FacebookDelivery = {
          receivedAt: new Date().toISOString(), formId, facebookLeadId: leadId,
          status: 'received', message: 'התקבלה הודעת ליד מ־Meta.',
        };
        await recordFacebookDelivery(settings, event);

        if (!leadId || !formId || (forms.length && !forms.includes(formId))) {
          ignored++;
          await recordFacebookDelivery(settings, {
            ...event, status: 'skipped', message: 'מזהה הליד או הטופס חסר, או שהטופס לא נבחר.',
          });
          continue;
        }

        try {
          if (settings.facebookAccessToken) {
            const details = await readFacebookLead(settings, leadId);
            if (facebookId(details.id) !== leadId || (details.form_id && facebookId(details.form_id) !== formId)) {
              throw new Error('Unexpected lead metadata');
            }
            const submitted = Date.parse(details.created_time);
            value.created_time = Number.isFinite(submitted) ? submitted / 1000 : value.created_time;
            value.ad_id = details.ad_id ?? value.ad_id;
            value.campaign_id = details.campaign_id ?? value.campaign_id;
            value.campaign_name = details.campaign_name ?? value.campaign_name;
            value.field_data = details.field_data ?? [];
            if (!formNames.has(formId)) {
              const form = await readFacebookForm(settings, formId).catch(() => null);
              formNames.set(formId, form?.name ?? '');
            }
          } else if (!value.field_data?.length) {
            await recordFacebookDelivery(settings, {
              ...event, status: 'error', message: 'יש לשמור Access Token כדי לקרוא את פרטי הליד.',
            });
            retry = true;
            continue;
          }

          const fields = value.field_data.map(field => field.name).filter(
            name => typeof name === 'string' && name.length <= 100,
          ).slice(0, 50);
          const saved = await saveFacebookLead({
            object: 'page', entry: [{ ...entry, changes: [change] }],
          }, leadId, { formName: formNames.get(formId) });
          const delivered = saved.hasContact && saved.status !== 'invalid';
          await recordFacebookDelivery(settings, {
            ...event,
            fields,
            status: delivered ? 'delivered' : saved.outcome === 'invalid' ? 'invalid' : 'skipped',
            message: delivered
              ? 'פרטי הליד עם שם וטלפון זמינים בלוח הבקרה.'
              : saved.outcome === 'existing'
                ? 'מזהה הליד כבר קיים בלוח הבקרה.'
                : 'הליד התקבל, אך פרטי הקשר לא עברו אימות. בדקו את שדות הטופס.',
          });
          processed++;
        } catch (error) {
          await recordFacebookDelivery(settings, { ...event, status: 'error', ...graphErrorDetails(error) });
          retry = true;
        }
      }
    }
    console.info('[facebook-webhook] POST handled', { processed, ignored, retry });
    return NextResponse.json({ received: true, processed, retry }, { status: retry ? 503 : 200 });
  } catch {
    safeLogger.error('facebook-webhook', 'Facebook lead delivery could not be processed');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
