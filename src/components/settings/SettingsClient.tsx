'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormInput } from '@/components/ui/FormInput';
import { Select } from '@/components/ui/Select';
import { SettingsCard } from '@/components/ui/SettingsCard';
import { TextArea } from '@/components/ui/TextArea';

type Setting = {
  key: string;
  label: string;
  group: 'arbox' | 'facebook' | 'googleSheets' | 'security';
  isSecret: boolean;
  value: string;
  hasValue: boolean;
};

type Branch = { id: string; name: string; arboxBranchId: string | null; isActive: boolean };
type Rule = {
  id: string;
  name: string;
  priority: number;
  field: string;
  operator: string;
  value: string;
  branchId: string | null;
  isActive: boolean;
};

function settingsToState(settings: Setting[]) {
  return Object.fromEntries(settings.map((setting) => [setting.key, setting.value])) as Record<string, string>;
}

export function SettingsClient({
  initialSettings,
  initialBranches,
  initialRules
}: {
  initialSettings: Setting[];
  initialBranches: Branch[];
  initialRules: Rule[];
}) {
  const [settings, setSettings] = useState(settingsToState(initialSettings));
  const [branches, setBranches] = useState(initialBranches);
  const [rules, setRules] = useState(initialRules);
  const [message, setMessage] = useState('');
  const [branchForm, setBranchForm] = useState({ name: '', arboxBranchId: '', isActive: true });
  const [ruleForm, setRuleForm] = useState({
    name: '',
    priority: '100',
    field: 'campaign_name',
    operator: 'contains',
    value: '',
    branchId: '',
    isActive: true
  });

  function updateSetting(key: string, value: string) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  async function saveSettings() {
    setMessage('Saving settings…');
    const response = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setMessage(json.error ?? 'Settings save failed.');
      return;
    }
    setSettings(settingsToState(json.data));
    setMessage('Settings saved.');
  }

  async function test(endpoint: '/api/test/arbox' | '/api/test/google-sheets') {
    setMessage('Testing connection…');
    const response = await fetch(endpoint, { method: 'POST' });
    const json = await response.json();
    setMessage(json.data?.message ?? json.error ?? 'Test completed.');
  }

  async function createBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch('/api/branches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(branchForm)
    });
    const json = await response.json();
    if (json.ok) {
      setBranches((prev) => [json.data, ...prev]);
      setBranchForm({ name: '', arboxBranchId: '', isActive: true });
    }
  }

  async function deleteBranch(id: string) {
    if (!confirm('Delete this branch?')) return;
    await fetch(`/api/branches/${id}`, { method: 'DELETE' });
    setBranches((prev) => prev.filter((branch) => branch.id !== id));
  }

  async function createRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch('/api/routing-rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...ruleForm, priority: Number(ruleForm.priority) })
    });
    const json = await response.json();
    if (json.ok) {
      setRules((prev) => [json.data, ...prev].sort((a, b) => a.priority - b.priority));
      setRuleForm({
        name: '',
        priority: '100',
        field: 'campaign_name',
        operator: 'contains',
        value: '',
        branchId: '',
        isActive: true
      });
    }
  }

  async function deleteRule(id: string) {
    if (!confirm('Delete this rule?')) return;
    await fetch(`/api/routing-rules/${id}`, { method: 'DELETE' });
    setRules((prev) => prev.filter((rule) => rule.id !== id));
  }

  const byGroup = (group: Setting['group']) => initialSettings.filter((setting) => setting.group === group);

  return (
    <div className="space-y-6">
      {message ? <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700 shadow-sm">{message}</div> : null}

      <SettingsCard title="Arbox API Settings" description="Fill these later when the official Arbox API details are available.">
        <div className="grid gap-4 md:grid-cols-2">
          {byGroup('arbox').map((setting) => (
            <SettingInput key={setting.key} setting={setting} value={settings[setting.key] ?? ''} onChange={updateSetting} />
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          <Button type="button" onClick={saveSettings}>Save Settings</Button>
          <Button type="button" className="bg-slate-600" onClick={() => test('/api/test/arbox')}>Test Arbox</Button>
        </div>
      </SettingsCard>

      <SettingsCard title="Facebook Lead Ads Settings" description="Used for Meta webhook verification and signature validation.">
        <div className="grid gap-4 md:grid-cols-2">
          {byGroup('facebook').map((setting) => (
            <SettingInput key={setting.key} setting={setting} value={settings[setting.key] ?? ''} onChange={updateSetting} />
          ))}
        </div>
        <div className="mt-4">
          <Button type="button" onClick={saveSettings}>Save Settings</Button>
        </div>
      </SettingsCard>

      <SettingsCard title="Google Sheets Settings" description="Optional status logging. The code includes a placeholder client until Google credentials are confirmed.">
        <div className="grid gap-4 md:grid-cols-2">
          {byGroup('googleSheets').map((setting) => (
            <SettingInput key={setting.key} setting={setting} value={settings[setting.key] ?? ''} onChange={updateSetting} />
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          <Button type="button" onClick={saveSettings}>Save Settings</Button>
          <Button type="button" className="bg-slate-600" onClick={() => test('/api/test/google-sheets')}>Test Google Sheets</Button>
        </div>
      </SettingsCard>

      <SettingsCard title="Security Settings" description="Webhook secrets and admin placeholders.">
        <div className="grid gap-4 md:grid-cols-2">
          {byGroup('security').map((setting) => (
            <SettingInput key={setting.key} setting={setting} value={settings[setting.key] ?? ''} onChange={updateSetting} />
          ))}
        </div>
        <p className="mt-3 text-xs text-amber-700">TODO: Add encryption-at-rest before production launch.</p>
        <div className="mt-4">
          <Button type="button" onClick={saveSettings}>Save Settings</Button>
        </div>
      </SettingsCard>

      <SettingsCard title="Branch Settings" description="Add every Arbox branch/account that leads can be routed into.">
        <form onSubmit={createBranch} className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
          <FormInput label="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm((prev) => ({ ...prev, name: e.target.value }))} required />
          <FormInput label="Arbox Branch/Account ID" value={branchForm.arboxBranchId} onChange={(e) => setBranchForm((prev) => ({ ...prev, arboxBranchId: e.target.value }))} />
          <div className="flex items-end"><Button>Add Branch</Button></div>
        </form>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b"><th className="py-2">Name</th><th>Arbox ID</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {branches.map((branch) => (
                <tr key={branch.id} className="border-b last:border-b-0">
                  <td className="py-2 font-medium">{branch.name}</td>
                  <td>{branch.arboxBranchId || '-'}</td>
                  <td>{branch.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="text-right"><button className="text-sm text-rose-600" onClick={() => deleteBranch(branch.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SettingsCard>

      <SettingsCard title="Routing Rules" description="Rules are checked by priority from lowest number to highest.">
        <form onSubmit={createRule} className="grid gap-4 md:grid-cols-3">
          <FormInput label="Rule Name" value={ruleForm.name} onChange={(e) => setRuleForm((prev) => ({ ...prev, name: e.target.value }))} required />
          <FormInput label="Priority" type="number" value={ruleForm.priority} onChange={(e) => setRuleForm((prev) => ({ ...prev, priority: e.target.value }))} />
          <Select label="Condition Field" value={ruleForm.field} onChange={(e) => setRuleForm((prev) => ({ ...prev, field: e.target.value }))}>
            <option value="source">Source</option>
            <option value="campaign_name">Campaign Name</option>
            <option value="form_name">Form Name</option>
            <option value="city">City</option>
            <option value="selected_branch">Selected Branch</option>
          </Select>
          <Select label="Operator" value={ruleForm.operator} onChange={(e) => setRuleForm((prev) => ({ ...prev, operator: e.target.value }))}>
            <option value="equals">Equals</option>
            <option value="contains">Contains</option>
            <option value="starts_with">Starts With</option>
            <option value="regex">Regex</option>
          </Select>
          <FormInput label="Value" value={ruleForm.value} onChange={(e) => setRuleForm((prev) => ({ ...prev, value: e.target.value }))} required />
          <Select label="Target Branch" value={ruleForm.branchId} onChange={(e) => setRuleForm((prev) => ({ ...prev, branchId: e.target.value }))} required>
            <option value="">Select branch</option>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </Select>
          <div className="md:col-span-3"><Button>Add Rule</Button></div>
        </form>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b"><th className="py-2">Priority</th><th>Name</th><th>Condition</th><th>Branch</th><th></th></tr></thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id} className="border-b last:border-b-0">
                  <td className="py-2">{rule.priority}</td>
                  <td className="font-medium">{rule.name}</td>
                  <td>{rule.field} {rule.operator} “{rule.value}”</td>
                  <td>{branches.find((branch) => branch.id === rule.branchId)?.name ?? '-'}</td>
                  <td className="text-right"><button className="text-sm text-rose-600" onClick={() => deleteRule(rule.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SettingsCard>
    </div>
  );
}

function SettingInput({
  setting,
  value,
  onChange
}: {
  setting: Setting;
  value: string;
  onChange: (key: string, value: string) => void;
}) {
  if (setting.key === 'googlePrivateKey') {
    return <TextArea label={setting.label} value={value} onChange={(e) => onChange(setting.key, e.target.value)} />;
  }

  if (setting.key === 'arboxAuthType') {
    return (
      <Select label={setting.label} value={value} onChange={(e) => onChange(setting.key, e.target.value)}>
        <option>Bearer Token</option>
        <option>API Key Header</option>
        <option>Custom Header</option>
      </Select>
    );
  }

  if (setting.key === 'googleSheetsEnabled') {
    return (
      <Select label={setting.label} value={value} onChange={(e) => onChange(setting.key, e.target.value)}>
        <option value="false">Disabled</option>
        <option value="true">Enabled</option>
      </Select>
    );
  }

  return (
    <FormInput
      label={setting.label}
      type={setting.isSecret ? 'password' : 'text'}
      value={value}
      onChange={(e) => onChange(setting.key, e.target.value)}
      placeholder={setting.isSecret && setting.hasValue ? 'Saved secret is masked' : undefined}
    />
  );
}
