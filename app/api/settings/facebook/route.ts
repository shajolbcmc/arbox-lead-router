import { NextRequest, NextResponse } from 'next/server';
import {
  FACEBOOK_SETTINGS_KEYS, FACEBOOK_WEBHOOK_PATH, checkFacebookLeadAccess, facebookFormIds,
  facebookId, graphErrorDetails, importPayload, listFacebookForms, readFacebookAppCallback,
  readFacebookForm, readFacebookFormQuestions, readFacebookLeadPage, readFacebookPage, readFacebookPageSubscription,
} from '@/lib/modules/facebook-graph';
import { syncFacebookLeads } from '@/lib/modules/facebook-sync';
import { readFacebookDelivery, saveFacebookLead } from '@/lib/modules/facebook-delivery';
import { getPublicSettings, getSettings, MASK, saveSettings } from '@/lib/modules/settings-service';
import { GET as verifyWebhook } from '@/app/api/webhooks/facebook/route';
import type { FacebookSettings } from '@/lib/modules/facebook-graph';

export const runtime = 'nodejs';
export const maxDuration = 60;

function failure(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

async function dashboardData() {
  const [all, settings] = await Promise.all([getPublicSettings(), getSettings()]);
  return {
    settings: Object.fromEntries(FACEBOOK_SETTINGS_KEYS.map(key => [key, all[key]])),
    delivery: await readFacebookDelivery(settings),
  };
}

export async function GET() {
  return NextResponse.json(await dashboardData(), { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: NextRequest) {
  const input = await request.json().catch(() => null) as Partial<FacebookSettings> | null;
  if (!input || typeof input !== 'object') return failure('נתוני הבקשה אינם תקינים.');
  const settings: Partial<FacebookSettings> = {};
  for (const key of FACEBOOK_SETTINGS_KEYS) {
    const value = input[key];
    if (value === undefined || value === MASK) continue;
    if (typeof value !== 'string' || value.length > 5000) return failure('ערך הגדרה אינו תקין.');
    settings[key] = value.trim();
  }
  for (const key of ['facebookAppId', 'facebookPageId'] as const) {
    if (settings[key] && !facebookId(settings[key])) return failure('מזהי העמוד והאפליקציה חייבים להיות מספריים.');
  }
  if (settings.facebookFormIds !== undefined) {
    const forms = facebookFormIds(settings.facebookFormIds);
    if (forms.some(id => !facebookId(id))) return failure('יש להזין מזהי טפסים מספריים, מופרדים בפסיקים.');
    settings.facebookFormIds = forms.join(',');
  }
  await saveSettings(settings);
  return NextResponse.json(await dashboardData());
}

async function report(label: string, check: () => Promise<{ ok: boolean; message: string }>) {
  try {
    return { label, ...await check() };
  } catch (error) {
    return { label, ok: false, ...graphErrorDetails(error) };
  }
}

async function checkConnection(request: NextRequest, settings: FacebookSettings) {
  const callback = new URL(FACEBOOK_WEBHOOK_PATH, request.nextUrl.origin);
  const configured = Boolean(facebookId(settings.facebookPageId) && settings.facebookAccessToken);
  const appConfigured = Boolean(facebookId(settings.facebookAppId) && settings.facebookAppSecret);
  const needsPage = { ok: false, message: 'יש לשמור Page ID ו־Access Token.' };
  const checks = await Promise.all([
    report('Verify Token', async () => {
      if (!settings.facebookVerifyToken) return { ok: false, message: 'יש לשמור Verify Token.' };
      const local = new URL(callback);
      local.search = new URLSearchParams({
        'hub.mode': 'subscribe', 'hub.verify_token': settings.facebookVerifyToken, 'hub.challenge': 'arbox-check',
      }).toString();
      const response = await verifyWebhook(new NextRequest(local));
      const ok = response.ok && await response.text() === 'arbox-check';
      return { ok, message: ok ? 'בדיקת האימות המקומית של Arbox עברה.' : 'בדיקת האימות המקומית נכשלה.' };
    }),
    report('Page / Access Token', async () => {
      if (!configured) return needsPage;
      const page = await readFacebookPage(settings);
      return { ok: page.id === settings.facebookPageId, message: `${page.name} (${page.id})` };
    }),
    report('Meta App Webhook', async () => {
      if (!appConfigured) return { ok: false, message: 'יש לשמור Meta App ID ו־App Secret.' };
      const url = await readFacebookAppCallback(settings);
      const ok = url === callback.href;
      return {
        ok,
        message: ok ? 'Meta הפעילה leadgen בכתובת זו.'
          : url ? 'Meta מפנה את ה־Webhook לכתובת אחרת.' : 'לא נמצא Webhook פעיל של Page / leadgen באפליקציה.',
      };
    }),
    report('Page / leadgen', async () => {
      if (!configured) return needsPage;
      if (!facebookId(settings.facebookAppId)) return { ok: false, message: 'יש לשמור Meta App ID.' };
      const ok = await readFacebookPageSubscription(settings);
      return { ok, message: ok ? 'העמוד רשום ל־leadgen באפליקציה זו.' : 'יש לרשום את העמוד ל־leadgen באפליקציה.' };
    }),
  ]);
  const selected = facebookFormIds(settings.facebookFormIds).find(id => facebookId(id));
  checks.push(await report('leads_retrieval', async () => {
    if (!configured) return needsPage;
    const formId = selected ?? (await listFacebookForms(settings))[0]?.id;
    if (!formId || !facebookId(formId)) return { ok: false, message: 'לא נמצא טופס שאפשר לבדוק.' };
    await checkFacebookLeadAccess(settings, formId);
    return { ok: true, message: `גישה לקריאת לידים אומתה עבור טופס ${formId}.` };
  }));
  return checks;
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return failure('נתוני הבקשה אינם תקינים.');
  const settings = await getSettings();

  if (body.action === 'sync' || body.action === 'sync-last-day') {
    const result = await syncFacebookLeads(settings, body.action === 'sync-last-day');
    return NextResponse.json(result, { status: result.error ? 400 : 200 });
  }
  if (body.action === 'test') {
    return NextResponse.json({ checks: await checkConnection(request, settings) });
  }
  if (!facebookId(settings.facebookPageId) || !settings.facebookAccessToken) {
    return failure('יש לשמור Page ID ו־Access Token.');
  }
  try {
    if (body.action === 'forms') {
      return NextResponse.json({ forms: await listFacebookForms(settings) });
    }
    if (body.action === 'questions') {
      const formId = facebookId(body.formId);
      const known = facebookFormIds(settings.facebookFormIds).includes(formId) ||
        (formId && (await listFacebookForms(settings)).some(form => form.id === formId));
      if (!known) return failure('הטופס לא נמצא בהגדרות או ברשימת טפסי העמוד.');
      return NextResponse.json({ questions: await readFacebookFormQuestions(settings, formId) });
    }
    if (body.action !== 'preview' && body.action !== 'import') return failure('פעולה אינה נתמכת.');
    const formId = facebookId(body.formId);
    const from = typeof body.from === 'string' ? Date.parse(body.from) : NaN;
    const until = typeof body.until === 'string' ? Date.parse(body.until) : NaN;
    const after = typeof body.after === 'string' ? body.after : '';
    if (!formId || !facebookFormIds(settings.facebookFormIds).includes(formId)) {
      return failure('יש לשמור את מזהה הטופס בהגדרות לפני הייבוא.');
    }
    if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until || after.length > 3000) {
      return failure('טווח התאריכים או הסמן אינם תקינים.');
    }
    const preview = body.action === 'preview';
    const batch = await readFacebookLeadPage(settings, formId, from, until, after, preview);
    const counts = { found: batch.leads.length, added: 0, existing: 0, failed: 0 };
    if (!preview && batch.leads.length) {
      const form = await readFacebookForm(settings, formId).catch(() => null);
      for (const lead of batch.leads) {
        try {
          const id = facebookId(lead.id);
          if (!id || (lead.form_id && facebookId(lead.form_id) !== formId)) {
            counts.failed++;
            continue;
          }
          const result = await saveFacebookLead(
            importPayload(settings.facebookPageId, formId, lead), id,
            { dashboardOnly: true, formName: form?.name },
          );
          if (result.outcome === 'invalid') counts.failed++;
          else counts[result.outcome]++;
        } catch {
          counts.failed++;
        }
      }
    }
    return NextResponse.json({ ...counts, after: batch.after });
  } catch (error) {
    const details = graphErrorDetails(error);
    return NextResponse.json({ error: details.message, ...details }, { status: 502 });
  }
}
