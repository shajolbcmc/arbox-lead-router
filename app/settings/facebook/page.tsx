'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import SettingsCard from '@/components/ui/SettingsCard';
import type { FacebookDelivery } from '@/lib/modules/facebook-delivery';
import type { FacebookForm, FacebookQuestion, FacebookSettings } from '@/lib/modules/facebook-graph';

const API = '/api/settings/facebook';
const fields = [
  { key: 'facebookVerifyToken', label: 'Verify Token', secret: true, hint: 'צרו ערך סודי ושמרו את אותו הערך גם ב־Meta Webhooks.' },
  { key: 'facebookAppId', label: 'Meta App ID', hint: 'ב־Meta Developers, תחת App settings → Basic.' },
  { key: 'facebookAppSecret', label: 'App Secret', secret: true, hint: 'באותו מסך ב־Meta, תחת App Secret.' },
  { key: 'facebookAccessToken', label: 'Access Token', secret: true, hint: 'Page Access Token או System User Token עם גישה לעמוד והרשאת leads_retrieval.' },
  { key: 'facebookPageId', label: 'Page ID', hint: 'מזהה העמוד המספרי ב־Meta Business Settings.' },
  { key: 'facebookFormIds', label: 'Form IDs', hint: 'מזהים מופרדים בפסיקים. אפשר לבחור מתוך הרשימה שלהלן. ערך ריק מאפשר לידים חדשים מכל הטפסים בעמוד.' },
] as const;

type Dashboard = { settings: FacebookSettings; delivery: FacebookDelivery | null };
type Check = { label: string; ok: boolean; message: string; code?: number; subcode?: number; reference?: string };
type Counts = { found: number; added: number; existing: number; failed: number };
type ImportReport = Counts & { errors: string[] };
type Batch = Counts & { after: string };
type SyncResult = {
  totals: { found: number; pendingExisting: number; added: number; sent: number; existing: number; needsAttention: number };
  forms: Array<{
    formId: string;
    checkedFrom?: string;
    checkedUntil?: string;
    found: number;
    error?: { message: string; code?: number; subcode?: number; reference?: string };
  }>;
};
const emptyCounts: Counts = { found: 0, added: 0, existing: 0, failed: 0 };

function dateInput(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

function splitIds(value: string) {
  return [...new Set(value.split(',').map(id => id.trim()).filter(Boolean))];
}

async function request<T>(method: 'GET' | 'PUT' | 'POST', data?: unknown): Promise<T> {
  const response = await fetch(API, {
    method, cache: 'no-store',
    ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    const reference = result.reference ? ` (Meta: ${result.reference})` : '';
    throw new Error((result.error ?? 'הבקשה נכשלה.') + reference);
  }
  return result as T;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'הבקשה נכשלה.';
}

export default function FacebookConnectionPage() {
  const [settings, setSettings] = useState<FacebookSettings | null>(null);
  const [origin, setOrigin] = useState('');
  const [delivery, setDelivery] = useState<FacebookDelivery | null>(null);
  const [forms, setForms] = useState<FacebookForm[] | null>(null);
  const [questions, setQuestions] = useState<Record<string, FacebookQuestion[]>>({});
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [from, setFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return dateInput(date);
  });
  const [to, setTo] = useState(() => dateInput(new Date()));
  const [preview, setPreview] = useState<ImportReport | null>(null);
  const [imported, setImported] = useState<ImportReport | null>(null);
  const [progress, setProgress] = useState<Counts | null>(null);

  useEffect(() => {
    request<Dashboard>('GET').then(data => {
      setSettings(data.settings);
      setDelivery(data.delivery);
      setOrigin(window.location.origin);
    }).catch(error => setError(errorMessage(error)));
  }, []);

  const update = (key: keyof FacebookSettings, value: string) => {
    if (key === 'facebookPageId' || key === 'facebookAccessToken') {
      setForms(null);
      setQuestions({});
    }
    setSettings(current => current ? { ...current, [key]: value } : current);
    setDirty(true);
    setChecks(null);
    setSyncResult(null);
    setPreview(null);
    setImported(null);
  };

  async function run(action: string, operation: () => Promise<void>) {
    setBusy(action);
    setNotice('');
    setError('');
    try {
      await operation();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy('');
    }
  }

  async function runImport(action: 'preview' | 'import') {
    setImported(null);
    if (action === 'preview') setPreview(null);
    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    end.setDate(end.getDate() + 1);
    if (!Number.isFinite(+start) || !Number.isFinite(+end) || start >= end) {
      throw new Error('יש לבחור טווח תאריכים תקין.');
    }
    const totals: ImportReport = { ...emptyCounts, errors: [] };
    setProgress({ ...emptyCounts });
    try {
      for (const formId of selected) {
        let after = '';
        try {
          do {
            const batch: Batch = await request<Batch>('POST', {
              action, formId, after, from: start.toISOString(), until: end.toISOString(),
            });
            totals.found += batch.found;
            totals.added += batch.added;
            totals.existing += batch.existing;
            totals.failed += batch.failed;
            after = batch.after;
            setProgress({ ...totals });
          } while (after);
        } catch (error) {
          totals.errors.push(`${formId}: ${errorMessage(error)}`);
        }
      }
      if (action === 'preview') setPreview(totals);
      else setImported(totals);
    } finally {
      setProgress(null);
    }
  }

  const webhook = `${origin}/api/webhooks/facebook`;
  const formIds = splitIds(settings?.facebookFormIds ?? '');
  const disableActions = Boolean(busy || dirty);
  const hasRange = selected.length > 0 && Boolean(from && to);
  const testLink = 'https://developers.facebook.com/tools/lead-ads-testing/';
  const leadFields = delivery?.fields?.join(', ');
  const deliveryLabels = {
    received: 'התקבל', delivered: 'מסירת ליד אומתה', skipped: 'דולג', invalid: 'פרטי קשר שגויים', error: 'שגיאה',
  };

  return (
    <div className="max-w-4xl space-y-6 p-4 sm:p-8">
      <header>
        <Link href="/settings" className="text-sm text-indigo-700 hover:underline">הגדרות</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">חיבור Facebook</h1>
      </header>

      <div aria-live="polite">
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      </div>

      {!settings && !error && <p className="text-sm text-slate-500">טוען הגדרות...</p>}
      {settings && <>
        <SettingsCard title="הגדרות חיבור" description="החשבון והטפסים שמהם Arbox תקבל לידים.">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-sm font-medium text-slate-700">Webhook URL</div>
            <code dir="ltr" className="block break-all text-start text-sm text-slate-800">{webhook}</code>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map(field => <FormInput
              key={field.key} name={field.key} label={field.label} hint={field.hint}
              value={settings[field.key]} onChange={value => update(field.key, value)}
              masked={'secret' in field} disabled={Boolean(busy)}
            />)}
          </div>
          <Button loading={busy === 'save'} disabled={Boolean(busy) || !dirty} onClick={() => void run('save', async () => {
            const data = await request<Dashboard>('PUT', settings);
            setSettings(data.settings);
            setDelivery(data.delivery);
            setSelected(current => current.filter(id => splitIds(data.settings.facebookFormIds).includes(id)));
            setDirty(false);
            setNotice('ההגדרות נשמרו.');
          })}>שמירת הגדרות</Button>
          {dirty && <p className="text-sm text-slate-600">שמרו את ההגדרות לפני בדיקה או ייבוא.</p>}
        </SettingsCard>

        <SettingsCard title="בדיקת חיבור" description="הבדיקה משתמשת בהגדרות השמורות וקוראת מידע מ־Meta.">
          <div className="flex flex-wrap gap-2">
            <Button loading={busy === 'test'} disabled={disableActions} onClick={() => void run('test', async () => {
              const { checks } = await request<{ checks: Check[] }>('POST', { action: 'test' });
              setChecks(checks);
            })}>Test Connection</Button>
            <Button variant="secondary" loading={busy === 'forms'} disabled={disableActions} onClick={() => void run('forms', async () => {
              const { forms } = await request<{ forms: FacebookForm[] }>('POST', { action: 'forms' });
              setForms(forms);
            })}>Load Forms</Button>
          </div>
          {checks && <div className="space-y-2">
            <p className={checks.every(check => check.ok)
              ? 'text-sm font-semibold text-emerald-700' : 'text-sm font-semibold text-amber-800'}>
              {checks.every(check => check.ok) ? 'כל בדיקות החיבור עברו' : 'חלק מבדיקות החיבור דורשות טיפול'}
            </p>
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {checks.map(check => <li key={check.label} className="p-3 text-sm">
              <span className={check.ok ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                {check.ok ? 'עבר' : 'נדרש טיפול'}
              </span>
              <strong className="ms-2">{check.label}</strong>
              <p className="mt-1 text-slate-600">{check.message}</p>
              {check.code !== undefined && <code dir="ltr" className="inline-block text-xs text-slate-500">
                Meta {check.code}{check.subcode !== undefined ? ` / ${check.subcode}` : ''}
                {check.reference ? ` · ${check.reference}` : ''}
              </code>}
            </li>)}
            </ul>
          </div>}
          {forms && <fieldset disabled={Boolean(busy)} className="space-y-2">
            <legend className="mb-2 font-medium">הטפסים של העמוד</legend>
            {forms.length === 0 && <p className="text-sm text-slate-500">Meta לא החזירה טפסים לעמוד.</p>}
            {forms.map(form => <div key={form.id} className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={formIds.includes(form.id)} onChange={event => {
                    const next = event.target.checked ? [...formIds, form.id] : formIds.filter(id => id !== form.id);
                    update('facebookFormIds', next.join(','));
                  }} />
                  <span>{form.name} <span dir="ltr" className="text-slate-500">({form.id}{form.status ? ` · ${form.status}` : ''})</span></span>
                </label>
                <Button variant="secondary" size="sm" loading={busy === `questions-${form.id}`} disabled={disableActions}
                  onClick={() => void run(`questions-${form.id}`, async () => {
                    const result = await request<{ questions: FacebookQuestion[] }>('POST', { action: 'questions', formId: form.id });
                    setQuestions(current => ({ ...current, [form.id]: result.questions }));
                  })}>הצגת שדות הטופס</Button>
              </div>
              {questions[form.id] && (questions[form.id].length ? <ul className="space-y-1 rounded-lg bg-slate-50 p-3 text-slate-700">
                {questions[form.id].map((question, index) => <li key={`${question.key ?? question.type}-${index}`}>
                  {question.label || question.type || question.key}
                  {question.key && question.key !== question.label && <code dir="ltr" className="ms-2 inline-block text-xs text-slate-500">{question.key}</code>}
                </li>)}
              </ul> : <p className="text-slate-500">Meta לא החזירה שדות לטופס.</p>)}
            </div>)}
          </fieldset>}
        </SettingsCard>

        <SettingsCard title="Debug" description="האירוע האחרון שהתקבל מהעמוד. בדיקת המסירה דורשת ליד חדש.">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" loading={busy === 'debug'} disabled={Boolean(busy)} onClick={() => void run('debug', async () => {
              setDelivery((await request<Dashboard>('GET')).delivery);
            })}>רענון</Button>
            <a href={testLink} target="_blank" rel="noreferrer" className="text-sm text-indigo-700 hover:underline">Meta Lead Ads Testing Tool</a>
          </div>
          {delivery ? <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
            <div className={delivery.status === 'delivered' ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-900'}>
              {deliveryLabels[delivery.status]}
            </div>
            <p>{delivery.message}</p>
            <dl className="grid gap-2 text-slate-600 sm:grid-cols-2">
              <div><dt className="font-medium">התקבל</dt><dd>{new Date(delivery.receivedAt).toLocaleString('he-IL')}</dd></div>
              <div><dt className="font-medium">Form ID</dt><dd>{delivery.formId || '—'}</dd></div>
              <div><dt className="font-medium">Lead ID</dt><dd>{delivery.facebookLeadId || '—'}</dd></div>
              {leadFields && <div><dt className="font-medium">שדות שהתקבלו</dt><dd dir="ltr" className="break-words">{leadFields}</dd></div>}
              {delivery.code !== undefined && <div><dt className="font-medium">Meta</dt><dd dir="ltr">{delivery.code}{delivery.subcode !== undefined ? ` / ${delivery.subcode}` : ''} {delivery.reference}</dd></div>}
            </dl>
          </div> : <p className="text-sm text-slate-500">טרם תועד אירוע ליד עבור החיבור הזה.</p>}
          <p className="text-sm text-slate-600">שדות נפוצים הם שם מלא, טלפון, אימייל ועיר. המידע הזמין תלוי בשאלות שהוגדרו בטופס.</p>
        </SettingsCard>

        <SettingsCard title="סנכרון לידים חדשים" description="משיכת לידים ישירות מ־Meta והעברתם דרך כללי הניתוב של Arbox.">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy === 'sync'} disabled={disableActions || !formIds.length}
              onClick={() => void run('sync', async () => {
                setSyncResult(null);
                setSyncResult(await request<SyncResult>('POST', { action: 'sync' }));
              })}>Sync Recent Leads</Button>
            <Button variant="secondary" loading={busy === 'sync-last-day'} disabled={disableActions || !formIds.length}
              onClick={() => void run('sync-last-day', async () => {
                setSyncResult(null);
                setSyncResult(await request<SyncResult>('POST', { action: 'sync-last-day' }));
              })}>Sync Last 24 Hours</Button>
          </div>
          {syncResult && <div aria-live="polite" className="space-y-2 text-sm">
            <p>נמצאו {syncResult.totals.found} · נוספו {syncResult.totals.added} · נשלחו לארבוקס {syncResult.totals.sent} · כבר קיימים {syncResult.totals.existing} · דורשים טיפול {syncResult.totals.needsAttention}</p>
            {syncResult.totals.pendingExisting > 0 && <p className="text-amber-800">
              {syncResult.totals.pendingExisting} לידים שכבר קיימים עדיין בהמתנה.
            </p>}
            {syncResult.forms.map(({ formId, checkedFrom, checkedUntil, found, error }) => (
              <div key={formId} className="rounded-lg border border-slate-200 p-3">
                <p>טופס {formId} · לידים שנמצאו {found}</p>
                {checkedFrom && checkedUntil && <p className="text-slate-600">
                  {new Date(checkedFrom).toLocaleString('he-IL')} עד {new Date(checkedUntil).toLocaleString('he-IL')}
                </p>}
                {error && <p className="text-red-700">
                  {error.message}
                  {error.code !== undefined && <code dir="ltr"> Meta {error.code}{error.subcode !== undefined ? ` / ${error.subcode}` : ''}</code>}
                </p>}
              </div>
            ))}
          </div>}
        </SettingsCard>

        <SettingsCard title="ייבוא לידים קיימים" description="הלידים נשמרים בלוח הבקרה בלבד.">
          {formIds.length ? <fieldset disabled={disableActions} className="space-y-2 text-sm">
            <legend className="mb-2 font-medium">טפסים לייבוא</legend>
            {formIds.map(id => <label key={id} className="flex items-center gap-2">
              <input type="checkbox" checked={selected.includes(id)} onChange={event => {
                setSelected(current => event.target.checked ? [...current, id] : current.filter(item => item !== id));
                setPreview(null);
                setImported(null);
              }} />
              {forms?.find(form => form.id === id)?.name ?? id}
            </label>)}
          </fieldset> : <p className="text-sm text-slate-600">בחרו ושמרו טופס אחד לפחות בהגדרות החיבור.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput name="importFrom" type="date" label="מתאריך" value={from} disabled={Boolean(busy)} onChange={value => {
              setFrom(value); setPreview(null); setImported(null);
            }} />
            <FormInput name="importTo" type="date" label="עד תאריך" value={to} disabled={Boolean(busy)} onChange={value => {
              setTo(value); setPreview(null); setImported(null);
            }} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy === 'preview'} disabled={disableActions || !hasRange}
              onClick={() => void run('preview', () => runImport('preview'))}>Preview</Button>
            <Button loading={busy === 'import'} disabled={disableActions || !hasRange || !preview?.found || Boolean(preview.errors.length)}
              onClick={() => void run('import', () => runImport('import'))}>Import Existing Leads</Button>
          </div>
          {progress && <p role="status" className="text-sm text-slate-600">לידים שעובדו עד כה: {progress.found}</p>}
          {preview && <p className="text-sm text-slate-700">לידים שנמצאו: {preview.found}</p>}
          {imported && <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            {[['נוספו', imported.added], ['כבר קיימים', imported.existing], ['נכשלו', imported.failed]].map(([label, count]) => (
              <div key={label} className="rounded-lg bg-slate-50 p-2"><dt>{label}</dt><dd className="font-semibold">{count}</dd></div>
            ))}
          </dl>}
          {(imported ?? preview)?.errors.map(message => <p key={message} role="alert" className="text-sm text-red-700">{message}</p>)}
        </SettingsCard>

        <SettingsCard title="הגדרה ב־Meta">
          <ol className="list-decimal space-y-2 ps-5 text-sm text-slate-700">
            <li>פתחו את האפליקציה ב־Meta Developers ובחרו Webhooks → Page.</li>
            <li>הדביקו את כתובת ה־Webhook ואת ה־Verify Token ששמרתם ולחצו Verify and Save.</li>
            <li>הפעילו leadgen באפליקציה וחברו את העמוד אליה.</li>
            <li>שלחו ליד בדיקה ובדקו את התוצאה ב־Debug.</li>
          </ol>
        </SettingsCard>
      </>}
    </div>
  );
}
