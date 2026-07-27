// app/settings/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import SettingsCard from '@/components/ui/SettingsCard';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import TextArea from '@/components/ui/TextArea';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';
import { isLanguage, type Language } from '@/lib/i18n/translations';

const MASK = '••••••••';

const defaultSettings = {
  appLanguage: 'en' as Language,
  arboxBaseUrl: 'https://arboxserver.arboxapp.com/api/public/v3',
  arboxApiKey: '',
  arboxAuthType: 'api-key',
  arboxHeaderName: 'api-key',
  arboxEndpoint: '/leads',
  arboxDefaultSourceId: '',
  arboxDefaultStatusId: '',
  arboxDefaultAssigneeId: '',
  arboxAllowSms: 'yes',
  arboxAllowEmail: 'yes',
  facebookVerifyToken: '',
  facebookAppSecret: '',
  facebookPageId: '',
  facebookFormIds: '',
  googleSheetsEnabled: 'false',
  googleSheetsId: '',
  googleSheetsName: 'Leads',
  googleServiceEmail: '',
  googlePrivateKey: '',
  webhookSecret: '',
};

type Settings = typeof defaultSettings;

type LookupItem = { id: string; name: string; locationId?: string; active?: string; role?: string; raw?: unknown };
type LookupSection = {
  key: string;
  title: string;
  endpoint: string;
  success: boolean;
  status?: number;
  message?: string;
  items: LookupItem[];
};

export default function SettingsPage() {
  const { toasts, addToast, removeToast } = useToast();
  const { t, language, setLanguage } = useI18n();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingArbox, setTestingArbox] = useState(false);
  const [fetchingArboxIds, setFetchingArboxIds] = useState(false);
  const [arboxLookups, setArboxLookups] = useState<LookupSection[]>([]);
  const [testingSheets, setTestingSheets] = useState(false);

  const AUTH_TYPES = useMemo(() => [
    { value: 'bearer',  label: t('bearerToken') },
    { value: 'api-key', label: t('apiKeyHeader') },
    { value: 'custom',  label: t('customHeaderName') },
  ], [t]);

  const LANGUAGE_OPTIONS = useMemo(() => [
    { value: 'en', label: t('english') },
    { value: 'he', label: t('hebrew') },
  ], [t]);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => {
        if (d.data) {
          const next = { ...defaultSettings, ...d.data } as Settings;
          if (!isLanguage(next.appLanguage)) next.appLanguage = 'en';
          setSettings(next);
          setLanguage(next.appLanguage);
        } else {
          setSettings(s => ({ ...s, appLanguage: language }));
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const set = (key: keyof Settings) => (val: string) =>
    setSettings(s => ({ ...s, [key]: key === 'appLanguage' && !isLanguage(val) ? 'en' : val } as Settings));

  const handleLanguageChange = (val: string) => {
    const nextLanguage = isLanguage(val) ? val : 'en';
    setLanguage(nextLanguage);
    setSettings(s => ({ ...s, appLanguage: nextLanguage }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (data.success) {
        if (data.data) {
          const next = { ...defaultSettings, ...data.data } as Settings;
          if (!isLanguage(next.appLanguage)) next.appLanguage = language;
          setSettings(next);
          setLanguage(next.appLanguage);
        }
        addToast(t('settingsSaved'), 'success');
      } else {
        addToast(data.error || t('failedToSaveSettings'), 'error');
      }
    } catch {
      addToast(t('networkErrorSavingSettings'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const testArbox = async () => {
    setTestingArbox(true);
    try {
      const res = await fetch('/api/test/arbox', { method: 'POST' });
      const data = await res.json();
      addToast(data.message, data.success ? 'success' : 'error');
    } catch {
      addToast(t('testRequestFailed'), 'error');
    } finally {
      setTestingArbox(false);
    }
  };

  const fetchArboxIds = async () => {
    setFetchingArboxIds(true);
    try {
      const res = await fetch('/api/arbox/lookup', { method: 'POST' });
      const data = await res.json();
      setArboxLookups(data.sections || []);
      addToast(data.message || 'Fetched Arbox IDs.', data.success ? 'success' : 'error');
    } catch {
      addToast('Failed to fetch Arbox IDs.', 'error');
    } finally {
      setFetchingArboxIds(false);
    }
  };

  const testSheets = async () => {
    setTestingSheets(true);
    try {
      const res = await fetch('/api/test/google-sheets', { method: 'POST' });
      const data = await res.json();
      addToast(data.message, data.success ? 'success' : 'warning');
    } catch {
      addToast(t('testRequestFailed'), 'error');
    } finally {
      setTestingSheets(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-400 text-sm">{t('loadingSettings')}</div>;

  return (
    <div className="p-8 max-w-3xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">{t('settings')}</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          {t('settingsDescription')}
        </p>
      </div>

      <div className="space-y-6">

        {/* ── Language ── */}
        <SettingsCard
          title={t('languageSettings')}
          description={t('languageSettingsDescription')}
        >
          <Select
            label={t('appLanguage')}
            name="appLanguage"
            value={settings.appLanguage}
            onChange={handleLanguageChange}
            options={LANGUAGE_OPTIONS}
            hint={t('appLanguageHint')}
          />
        </SettingsCard>

        {/* ── Arbox API ── */}
        <SettingsCard
          title={t('arboxApi')}
          description={t('arboxApiDescription')}
        >
          <FormInput
            label={t('apiBaseUrl')}
            name="arboxBaseUrl"
            value={settings.arboxBaseUrl}
            onChange={set('arboxBaseUrl')}
            placeholder="https://arboxserver.arboxapp.com/api/public/v3"
            hint={t('apiBaseUrlHint')}
          />
          <Select
            label={t('authType')}
            name="arboxAuthType"
            value={settings.arboxAuthType}
            onChange={set('arboxAuthType')}
            options={AUTH_TYPES}
          />
          {(settings.arboxAuthType === 'api-key' || settings.arboxAuthType === 'custom') && (
            <FormInput
              label={t('headerName')}
              name="arboxHeaderName"
              value={settings.arboxHeaderName}
              onChange={set('arboxHeaderName')}
              placeholder="api-key"
              hint={t('headerNameHint')}
            />
          )}
          <FormInput
            label={t('apiKeyToken')}
            name="arboxApiKey"
            value={settings.arboxApiKey}
            onChange={set('arboxApiKey')}
            placeholder={settings.arboxApiKey === MASK ? MASK : t('apiKeyPlaceholder')}
            masked
            hint={t('apiKeyHint')}
          />
          <FormInput
            label={t('leadCreateEndpoint')}
            name="arboxEndpoint"
            value={settings.arboxEndpoint}
            onChange={set('arboxEndpoint')}
            placeholder="/leads"
            hint={t('leadCreateEndpointHint')}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormInput
              label={t('arboxDefaultSourceId')}
              name="arboxDefaultSourceId"
              value={settings.arboxDefaultSourceId}
              onChange={set('arboxDefaultSourceId')}
              placeholder="42"
              hint={t('arboxDefaultSourceIdHint')}
            />
            <FormInput
              label={t('arboxDefaultStatusId')}
              name="arboxDefaultStatusId"
              value={settings.arboxDefaultStatusId}
              onChange={set('arboxDefaultStatusId')}
              placeholder="30"
              hint={t('arboxDefaultStatusIdHint')}
            />
            <FormInput
              label={t('arboxDefaultAssigneeId')}
              name="arboxDefaultAssigneeId"
              value={settings.arboxDefaultAssigneeId}
              onChange={set('arboxDefaultAssigneeId')}
              placeholder="456"
              hint={t('arboxDefaultAssigneeIdHint')}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label={t('arboxAllowSms')}
              name="arboxAllowSms"
              value={settings.arboxAllowSms}
              onChange={set('arboxAllowSms')}
              options={[{ value: 'yes', label: t('yes') }, { value: 'no', label: t('no') }]}
            />
            <Select
              label={t('arboxAllowEmail')}
              name="arboxAllowEmail"
              value={settings.arboxAllowEmail}
              onChange={set('arboxAllowEmail')}
              options={[{ value: 'yes', label: t('yes') }, { value: 'no', label: t('no') }]}
            />
          </div>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={testArbox} loading={testingArbox}>
              {t('testConnection')}
            </Button>
            <Button variant="secondary" size="sm" onClick={fetchArboxIds} loading={fetchingArboxIds}>
              Fetch Arbox IDs
            </Button>
          </div>
          <p className="mt-2 text-xs text-amber-600">
            {t('arboxTodo')}
          </p>

          {arboxLookups.length > 0 && (
            <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Arbox IDs from the connected account</h3>
                <p className="text-xs text-slate-500 mt-1">These live Arbox values are used by Routing Rules. Team member assignment uses the real user_id returned by /users/allStaffMembers.</p>
              </div>

              {arboxLookups.map(section => (
                <div key={section.key} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">{section.title}</div>
                      <div className="text-[11px] text-slate-400 font-mono">GET {section.endpoint}</div>
                    </div>
                    <span className={section.success ? 'text-[11px] font-semibold text-emerald-600' : 'text-[11px] font-semibold text-red-600'}>
                      {section.success ? `HTTP ${section.status || 200}` : (section.message || 'Failed')}
                    </span>
                  </div>

                  {section.items.length > 0 ? (
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="text-left font-medium px-3 py-2 w-28">ID</th>
                            <th className="text-left font-medium px-3 py-2">Name</th>
                            {section.key === 'users' && (
                              <>
                                <th className="text-left font-medium px-3 py-2 w-28">Location ID</th>
                                <th className="text-left font-medium px-3 py-2 w-28">Role</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {section.items.slice(0, 100).map((item, index) => (
                            <tr key={`${section.key}-${item.id}-${index}`} className="border-t border-slate-100">
                              <td className="px-3 py-2 font-mono text-slate-900">{item.id}</td>
                              <td className="px-3 py-2 text-slate-700">{item.name}</td>
                              {section.key === 'users' && (
                                <>
                                  <td className="px-3 py-2 font-mono text-slate-500">{item.locationId || '—'}</td>
                                  <td className="px-3 py-2 text-slate-500">{item.role || '—'}</td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="px-3 py-3 text-xs text-slate-500">No records returned or this API key does not have permission for this endpoint.</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </SettingsCard>

        {/* ── Facebook ── */}
        <SettingsCard
          title={t('facebookLeadAds')}
          description={t('facebookLeadAdsDescription')}
        >
          <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-600 font-mono border border-slate-200">
            {t('webhookUrl')}: <strong>{typeof window !== 'undefined' ? window.location.origin : 'https://yourdomain.com'}/api/webhooks/facebook</strong>
          </div>
          <FormInput
            label={t('verifyToken')}
            name="facebookVerifyToken"
            value={settings.facebookVerifyToken}
            onChange={set('facebookVerifyToken')}
            placeholder="arbox_verify_2025"
            hint={t('verifyTokenHint')}
          />
          <FormInput
            label={t('appSecret')}
            name="facebookAppSecret"
            value={settings.facebookAppSecret}
            onChange={set('facebookAppSecret')}
            placeholder={settings.facebookAppSecret === MASK ? MASK : t('facebookAppSecretPlaceholder')}
            masked
            hint={t('appSecretHint')}
          />
          <FormInput
            label={t('pageId')}
            name="facebookPageId"
            value={settings.facebookPageId}
            onChange={set('facebookPageId')}
            placeholder="123456789012345"
          />
          <FormInput
            label={t('formIdsComma')}
            name="facebookFormIds"
            value={settings.facebookFormIds}
            onChange={set('facebookFormIds')}
            placeholder="111111111,222222222"
            hint={t('formIdsHint')}
          />
        </SettingsCard>

        {/* ── Google Sheets ── */}
        <SettingsCard
          title={t('googleSheetsLogging')}
          description={t('googleSheetsDescription')}
        >
          <Select
            label={t('enableGoogleSheets')}
            name="googleSheetsEnabled"
            value={settings.googleSheetsEnabled}
            onChange={set('googleSheetsEnabled')}
            options={[{ value: 'false', label: t('disabled') }, { value: 'true', label: t('enabled') }]}
          />
          {settings.googleSheetsEnabled === 'true' && (
            <>
              <FormInput
                label={t('spreadsheetId')}
                name="googleSheetsId"
                value={settings.googleSheetsId}
                onChange={set('googleSheetsId')}
                placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
                hint={t('spreadsheetIdHint')}
              />
              <FormInput
                label={t('sheetTabName')}
                name="googleSheetsName"
                value={settings.googleSheetsName}
                onChange={set('googleSheetsName')}
                placeholder="Leads"
              />
              <FormInput
                label={t('serviceAccountEmail')}
                name="googleServiceEmail"
                value={settings.googleServiceEmail}
                onChange={set('googleServiceEmail')}
                placeholder="lead-router@your-project.iam.gserviceaccount.com"
                hint={t('serviceAccountEmailHint')}
              />
              <TextArea
                label={t('serviceAccountPrivateKey')}
                name="googlePrivateKey"
                value={settings.googlePrivateKey === MASK ? '' : settings.googlePrivateKey}
                onChange={set('googlePrivateKey')}
                placeholder={'-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----'}
                hint={t('privateKeyHint')}
                rows={5}
              />
              <div className="pt-1">
                <Button variant="secondary" size="sm" onClick={testSheets} loading={testingSheets}>
                  {t('testSheetsConnection')}
                </Button>
                <p className="mt-2 text-xs text-amber-600">
                  {t('sheetsTodo')}
                </p>
              </div>
            </>
          )}
        </SettingsCard>

        {/* ── Security ── */}
        <SettingsCard
          title={t('security')}
          description={t('securityDescription')}
        >
          <FormInput
            label={t('websiteWebhookSecret')}
            name="webhookSecret"
            value={settings.webhookSecret}
            onChange={set('webhookSecret')}
            placeholder={settings.webhookSecret === MASK ? MASK : t('webhookSecretPlaceholder')}
            masked
            hint={t('webhookSecretHint')}
          />
          <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-600 border border-slate-200">
            <p className="font-semibold mb-1">{t('websiteWebhookEndpoint')}</p>
            <code className="font-mono">{typeof window !== 'undefined' ? window.location.origin : 'https://yourdomain.com'}/api/webhooks/website</code>
            <p className="mt-2">{t('postJsonHeader')} <code className="font-mono">x-webhook-secret: &lt;your-secret&gt;</code></p>
          </div>
          <p className="text-xs text-slate-400">
            {t('securityTodo')}
          </p>
        </SettingsCard>

        {/* ── Quick links ── */}
        <div className="grid grid-cols-2 gap-4">
          <a
            href="/settings/branches"
            className="block bg-white border border-slate-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
          >
            <div className="text-lg mb-1">🏢</div>
            <div className="font-semibold text-slate-900 text-sm">{t('branchManager')}</div>
            <div className="text-xs text-slate-500 mt-0.5">{t('branchManagerDescription')}</div>
          </a>
          <a
            href="/settings/routing"
            className="block bg-white border border-slate-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
          >
            <div className="text-lg mb-1">🔀</div>
            <div className="font-semibold text-slate-900 text-sm">{t('routingRules')}</div>
            <div className="text-xs text-slate-500 mt-0.5">{t('routingRulesDescription')}</div>
          </a>
        </div>

        {/* Save button */}
        <div className="flex items-center gap-3 pt-2 pb-8">
          <Button onClick={handleSave} loading={saving} size="lg">
            {t('saveAllSettings')}
          </Button>
          <span className="text-xs text-slate-400">{t('changesTakeEffect')}</span>
        </div>
      </div>
    </div>
  );
}
