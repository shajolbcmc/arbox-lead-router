// app/settings/page.tsx
'use client';

import { useEffect, useState } from 'react';
import SettingsCard from '@/components/ui/SettingsCard';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import TextArea from '@/components/ui/TextArea';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';

const MASK = '••••••••';

const AUTH_TYPES = [
  { value: 'bearer',  label: 'Bearer Token (Authorization: Bearer <token>)' },
  { value: 'api-key', label: 'API Key Header (e.g. x-api-key)' },
  { value: 'custom',  label: 'Custom Header Name' },
];

const defaultSettings = {
  arboxBaseUrl: '',
  arboxApiKey: '',
  arboxAuthType: 'bearer',
  arboxHeaderName: 'Authorization',
  arboxEndpoint: '/leads',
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

export default function SettingsPage() {
  const { toasts, addToast, removeToast } = useToast();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingArbox, setTestingArbox] = useState(false);
  const [testingSheets, setTestingSheets] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => {
        if (d.data) setSettings({ ...defaultSettings, ...d.data });
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const set = (key: keyof Settings) => (val: string) =>
    setSettings(s => ({ ...s, [key]: val }));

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
        if (data.data) setSettings({ ...defaultSettings, ...data.data });
        addToast('Settings saved successfully.', 'success');
      } else {
        addToast(data.error || 'Failed to save settings.', 'error');
      }
    } catch {
      addToast('Network error saving settings.', 'error');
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
      addToast('Test request failed.', 'error');
    } finally {
      setTestingArbox(false);
    }
  };

  const testSheets = async () => {
    setTestingSheets(true);
    try {
      const res = await fetch('/api/test/google-sheets', { method: 'POST' });
      const data = await res.json();
      addToast(data.message, data.success ? 'success' : 'warning');
    } catch {
      addToast('Test request failed.', 'error');
    } finally {
      setTestingSheets(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-400 text-sm">Loading settings...</div>;

  return (
    <div className="p-8 max-w-3xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Configure API credentials, routing, branches, and security. All secrets are stored server-side only.
        </p>
      </div>

      <div className="space-y-6">

        {/* ── Arbox API ── */}
        <SettingsCard
          title="Arbox API"
          description="Connection settings for the Arbox CRM API. Fill these once you have the API documentation."
        >
          <FormInput
            label="API Base URL"
            name="arboxBaseUrl"
            value={settings.arboxBaseUrl}
            onChange={set('arboxBaseUrl')}
            placeholder="https://api.arbox.me/v2"
            hint="Base URL without trailing slash."
          />
          <Select
            label="Auth Type"
            name="arboxAuthType"
            value={settings.arboxAuthType}
            onChange={set('arboxAuthType')}
            options={AUTH_TYPES}
          />
          {(settings.arboxAuthType === 'api-key' || settings.arboxAuthType === 'custom') && (
            <FormInput
              label="Header Name"
              name="arboxHeaderName"
              value={settings.arboxHeaderName}
              onChange={set('arboxHeaderName')}
              placeholder="x-api-key"
              hint="The HTTP header name to send the API key in."
            />
          )}
          <FormInput
            label="API Key / Token"
            name="arboxApiKey"
            value={settings.arboxApiKey}
            onChange={set('arboxApiKey')}
            placeholder={settings.arboxApiKey === MASK ? MASK : 'Enter API key or token'}
            masked
            hint="Masked after saving. Leave unchanged to keep current value."
          />
          <FormInput
            label="Lead Create Endpoint"
            name="arboxEndpoint"
            value={settings.arboxEndpoint}
            onChange={set('arboxEndpoint')}
            placeholder="/leads"
            hint="Path appended to base URL when creating a lead. e.g. /leads or /prospects"
          />
          <div className="pt-1">
            <Button variant="secondary" size="sm" onClick={testArbox} loading={testingArbox}>
              Test Connection
            </Button>
            <p className="mt-2 text-xs text-amber-600">
              ⚠ TODO: Confirm exact Arbox field names (branch_id, phone, email, etc.) once API docs are received.
            </p>
          </div>
        </SettingsCard>

        {/* ── Facebook ── */}
        <SettingsCard
          title="Facebook Lead Ads"
          description="Webhook settings for receiving leads from Meta Lead Ads."
        >
          <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-600 font-mono border border-slate-200">
            Webhook URL: <strong>{typeof window !== 'undefined' ? window.location.origin : 'https://yourdomain.com'}/api/webhooks/facebook</strong>
          </div>
          <FormInput
            label="Verify Token"
            name="facebookVerifyToken"
            value={settings.facebookVerifyToken}
            onChange={set('facebookVerifyToken')}
            placeholder="arbox_verify_2025"
            hint="Must match the verify token you enter in Meta for Developers → Webhooks."
          />
          <FormInput
            label="App Secret"
            name="facebookAppSecret"
            value={settings.facebookAppSecret}
            onChange={set('facebookAppSecret')}
            placeholder={settings.facebookAppSecret === MASK ? MASK : 'Enter Facebook App Secret'}
            masked
            hint="Used to verify X-Hub-Signature-256 on incoming webhooks. Optional but recommended."
          />
          <FormInput
            label="Page ID"
            name="facebookPageId"
            value={settings.facebookPageId}
            onChange={set('facebookPageId')}
            placeholder="123456789012345"
          />
          <FormInput
            label="Form IDs (comma-separated)"
            name="facebookFormIds"
            value={settings.facebookFormIds}
            onChange={set('facebookFormIds')}
            placeholder="111111111,222222222"
            hint="Optional. If set, only these form IDs will be processed."
          />
        </SettingsCard>

        {/* ── Google Sheets ── */}
        <SettingsCard
          title="Google Sheets Logging"
          description="Optional audit log. Lead processing continues even if Sheets logging fails."
        >
          <Select
            label="Enable Google Sheets Logging"
            name="googleSheetsEnabled"
            value={settings.googleSheetsEnabled}
            onChange={set('googleSheetsEnabled')}
            options={[{ value: 'false', label: 'Disabled' }, { value: 'true', label: 'Enabled' }]}
          />
          {settings.googleSheetsEnabled === 'true' && (
            <>
              <FormInput
                label="Spreadsheet ID"
                name="googleSheetsId"
                value={settings.googleSheetsId}
                onChange={set('googleSheetsId')}
                placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
                hint="From the URL: docs.google.com/spreadsheets/d/[ID]/edit"
              />
              <FormInput
                label="Sheet / Tab Name"
                name="googleSheetsName"
                value={settings.googleSheetsName}
                onChange={set('googleSheetsName')}
                placeholder="Leads"
              />
              <FormInput
                label="Service Account Email"
                name="googleServiceEmail"
                value={settings.googleServiceEmail}
                onChange={set('googleServiceEmail')}
                placeholder="lead-router@your-project.iam.gserviceaccount.com"
                hint="Share the spreadsheet with this email (Editor access)."
              />
              <TextArea
                label="Service Account Private Key"
                name="googlePrivateKey"
                value={settings.googlePrivateKey === MASK ? '' : settings.googlePrivateKey}
                onChange={set('googlePrivateKey')}
                placeholder={'-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----'}
                hint="Paste the private_key value from your service account JSON file."
                rows={5}
              />
              <div className="pt-1">
                <Button variant="secondary" size="sm" onClick={testSheets} loading={testingSheets}>
                  Test Sheets Connection
                </Button>
                <p className="mt-2 text-xs text-amber-600">
                  ⚠ TODO: Uncomment the Google Sheets client in lib/modules/sheets-logger.ts once credentials are confirmed.
                </p>
              </div>
            </>
          )}
        </SettingsCard>

        {/* ── Security ── */}
        <SettingsCard
          title="Security"
          description="Webhook authentication for website form submissions."
        >
          <FormInput
            label="Website Webhook Secret"
            name="webhookSecret"
            value={settings.webhookSecret}
            onChange={set('webhookSecret')}
            placeholder={settings.webhookSecret === MASK ? MASK : 'Enter a strong random secret'}
            masked
            hint="Send this as the x-webhook-secret header when POSTing leads from your website."
          />
          <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-600 border border-slate-200">
            <p className="font-semibold mb-1">Website Webhook Endpoint:</p>
            <code className="font-mono">{typeof window !== 'undefined' ? window.location.origin : 'https://yourdomain.com'}/api/webhooks/website</code>
            <p className="mt-2">POST JSON with header: <code className="font-mono">x-webhook-secret: &lt;your-secret&gt;</code></p>
          </div>
          <p className="text-xs text-slate-400">
            TODO: Add encryption-at-rest for secrets stored in the database (AES-256-GCM recommended).
            TODO: Implement admin password protection for this settings page.
          </p>
        </SettingsCard>

        {/* ── Quick links ── */}
        <div className="grid grid-cols-2 gap-4">
          <a
            href="/settings/branches"
            className="block bg-white border border-slate-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
          >
            <div className="text-lg mb-1">🏢</div>
            <div className="font-semibold text-slate-900 text-sm">Branch Manager</div>
            <div className="text-xs text-slate-500 mt-0.5">Add, edit, and toggle Arbox branches</div>
          </a>
          <a
            href="/settings/routing"
            className="block bg-white border border-slate-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:bg-indigo-50 transition-colors"
          >
            <div className="text-lg mb-1">🔀</div>
            <div className="font-semibold text-slate-900 text-sm">Routing Rules</div>
            <div className="text-xs text-slate-500 mt-0.5">Configure which leads go to which branch</div>
          </a>
        </div>

        {/* Save button */}
        <div className="flex items-center gap-3 pt-2 pb-8">
          <Button onClick={handleSave} loading={saving} size="lg">
            Save All Settings
          </Button>
          <span className="text-xs text-slate-400">Changes take effect immediately.</span>
        </div>
      </div>
    </div>
  );
}
