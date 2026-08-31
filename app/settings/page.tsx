// app/settings/page.tsx
'use client';

import { useEffect, useState } from 'react';
import SettingsCard from '@/components/ui/SettingsCard';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import TextArea from '@/components/ui/TextArea';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

const MASK = '••••••••';

const defaultSettings = {
  appLanguage: 'he' as const,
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
  smtpEnabled: 'false',
  smtpHost: 'smtp.gmail.com',
  smtpPort: '465',
  smtpSecure: 'true',
  smtpUsername: '',
  smtpPassword: '',
  smtpFromName: 'מערכת ניהול לידים',
  smtpFromEmail: '',
  smtpRecipients: '',
};

type Settings = typeof defaultSettings;

function normalizeSettings(data: Record<string, unknown> | undefined): Settings {
  const value = data ?? {};
  return {
    appLanguage: 'he',
    facebookVerifyToken: String(value.facebookVerifyToken ?? ''),
    facebookAppSecret: String(value.facebookAppSecret ?? ''),
    facebookPageId: String(value.facebookPageId ?? ''),
    facebookFormIds: String(value.facebookFormIds ?? ''),
    googleSheetsEnabled: String(value.googleSheetsEnabled ?? 'false'),
    googleSheetsId: String(value.googleSheetsId ?? ''),
    googleSheetsName: String(value.googleSheetsName ?? 'Leads'),
    googleServiceEmail: String(value.googleServiceEmail ?? ''),
    googlePrivateKey: String(value.googlePrivateKey ?? ''),
    webhookSecret: String(value.webhookSecret ?? ''),
    smtpEnabled: String(value.smtpEnabled ?? 'false'),
    smtpHost: String(value.smtpHost ?? 'smtp.gmail.com'),
    smtpPort: String(value.smtpPort ?? '465'),
    smtpSecure: String(value.smtpSecure ?? 'true'),
    smtpUsername: String(value.smtpUsername ?? ''),
    smtpPassword: String(value.smtpPassword ?? ''),
    smtpFromName: String(value.smtpFromName ?? 'מערכת ניהול לידים'),
    smtpFromEmail: String(value.smtpFromEmail ?? ''),
    smtpRecipients: String(value.smtpRecipients ?? ''),
  };
}

export default function SettingsPage() {
  const { toasts, addToast, removeToast } = useToast();
  const { t } = useI18n();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSheets, setTestingSheets] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [siteOrigin, setSiteOrigin] = useState('');

  useEffect(() => {
    setSiteOrigin(window.location.origin);
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => {
        setSettings(normalizeSettings(d.data));
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const set = (key: keyof Settings) => (val: string) =>
    setSettings(current => ({ ...current, [key]: val, appLanguage: 'he' } as Settings));

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, appLanguage: 'he' }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.data) {
          setSettings(normalizeSettings(data.data));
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

  const testSmtp = async () => {
    setTestingSmtp(true);
    try {
      const res = await fetch('/api/test/smtp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      addToast(data.message || t('smtpConnectionFailed'), data.success ? 'success' : 'warning');
    } catch {
      addToast(t('testRequestFailed'), 'error');
    } finally {
      setTestingSmtp(false);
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

        {/* ── Facebook ── */}
        <SettingsCard
          title={t('facebookLeadAds')}
          description={t('facebookLeadAdsDescription')}
        >
          <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-600 font-mono border border-slate-200">
            {t('webhookUrl')}: <strong dir="ltr">{siteOrigin ? `${siteOrigin}/api/webhooks/facebook` : '/api/webhooks/facebook'}</strong>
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

        {/* ── Email notifications ── */}
        <SettingsCard
          title={t('emailNotifications')}
          description={t('emailNotificationsDescription')}
        >
          <Select
            label={t('enableEmailNotifications')}
            name="smtpEnabled"
            value={settings.smtpEnabled}
            onChange={set('smtpEnabled')}
            options={[{ value: 'false', label: t('disabled') }, { value: 'true', label: t('enabled') }]}
          />
          {settings.smtpEnabled === 'true' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormInput
                  label={t('smtpHost')}
                  name="smtpHost"
                  value={settings.smtpHost}
                  onChange={set('smtpHost')}
                  placeholder="smtp.gmail.com"
                  required
                />
                <FormInput
                  label={t('smtpPort')}
                  name="smtpPort"
                  type="number"
                  value={settings.smtpPort}
                  onChange={set('smtpPort')}
                  placeholder="465"
                  required
                />
              </div>
              <Select
                label={t('smtpSecurity')}
                name="smtpSecure"
                value={settings.smtpSecure}
                onChange={set('smtpSecure')}
                options={[
                  { value: 'true', label: t('smtpDirectTls') },
                  { value: 'false', label: t('smtpStartTls') },
                ]}
                hint={t('smtpSecurityHint')}
              />
              <FormInput
                label={t('smtpUsername')}
                name="smtpUsername"
                type="email"
                value={settings.smtpUsername}
                onChange={set('smtpUsername')}
                placeholder="notifications@gmail.com"
                required
              />
              <FormInput
                label={t('smtpPassword')}
                name="smtpPassword"
                value={settings.smtpPassword}
                onChange={set('smtpPassword')}
                placeholder={settings.smtpPassword === MASK ? MASK : t('smtpPasswordPlaceholder')}
                masked
                required
                hint={t('smtpPasswordHint')}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormInput
                  label={t('smtpFromName')}
                  name="smtpFromName"
                  value={settings.smtpFromName}
                  onChange={set('smtpFromName')}
                  placeholder="מערכת ניהול לידים"
                />
                <FormInput
                  label={t('smtpFromEmail')}
                  name="smtpFromEmail"
                  type="email"
                  value={settings.smtpFromEmail}
                  onChange={set('smtpFromEmail')}
                  placeholder={settings.smtpUsername || 'notifications@gmail.com'}
                  hint={t('smtpFromEmailHint')}
                />
              </div>
              <TextArea
                label={t('smtpRecipients')}
                name="smtpRecipients"
                value={settings.smtpRecipients}
                onChange={set('smtpRecipients')}
                placeholder={'manager@example.com\nteam@example.com'}
                hint={t('smtpRecipientsHint')}
                rows={3}
                required
              />
              <div className="pt-1">
                <Button variant="secondary" size="sm" onClick={testSmtp} loading={testingSmtp}>
                  {t('testSmtpConnection')}
                </Button>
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
            <code className="font-mono" dir="ltr">{siteOrigin ? `${siteOrigin}/api/webhooks/website` : '/api/webhooks/website'}</code>
            <p className="mt-2">{t('postJsonHeader')} <code className="font-mono">x-webhook-secret: &lt;your-secret&gt;</code></p>
          </div>
          <p className="text-xs text-slate-400">
            {t('securityTodo')}
          </p>
        </SettingsCard>

        {/* ── Quick links ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <a
            href="/settings/arbox-accounts"
            className="block bg-white border border-slate-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
          >
            <div className="text-lg mb-1">🔐</div>
            <div className="font-semibold text-slate-900 text-sm">{t('arboxAccounts')}</div>
            <div className="text-xs text-slate-500 mt-0.5">{t('arboxAccountsSettingsDescription')}</div>
          </a>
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
          <a
            href="/campaigns"
            className="block bg-white border border-slate-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
          >
            <div className="text-lg mb-1">🎯</div>
            <div className="font-semibold text-slate-900 text-sm">{t('campaignManagement')}</div>
            <div className="text-xs text-slate-500 mt-0.5">{t('campaignManagementDescription')}</div>
          </a>
          <a
            href="/settings/courses"
            className="block bg-white border border-slate-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
          >
            <div className="text-lg mb-1">📚</div>
            <div className="font-semibold text-slate-900 text-sm">{t('courseManagement')}</div>
            <div className="text-xs text-slate-500 mt-0.5">{t('courseManagementDescription')}</div>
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
