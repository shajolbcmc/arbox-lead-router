'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import TextArea from '@/components/ui/TextArea';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

interface ArboxAccount {
  id: string;
  name: string;
  isActive: boolean;
  isDefault: boolean;
}

interface Branch {
  id: string;
  name: string;
  arboxBranchId: string;
  arboxAccountId: string;
  isActive: boolean;
}

interface Campaign {
  id: string;
  name: string;
  campaignId: string;
  source: string;
  isActive: boolean;
}

interface RoutingRule {
  id: string;
  name: string;
  priority: number;
  field: string;
  operator: string;
  value: string;
  arboxAccountId: string;
  assigneeId: string;
  assigneeName: string;
  sourceId: string;
  sourceName: string;
  statusId: string;
  statusName: string;
  campaignOverride: string;
  commentOverride: string;
  isActive: boolean;
  branchId: string;
  branch: Branch;
  arboxAccount: ArboxAccount;
}

interface LookupItem {
  id: string;
  name: string;
  locationId?: string;
  active?: string;
  role?: string;
  raw?: Record<string, unknown>;
}

interface LookupSection {
  key: string;
  success: boolean;
  message?: string;
  items: LookupItem[];
}

const EMPTY_FORM = {
  name: '',
  priority: '0',
  field: 'campaign_name',
  operator: 'contains',
  value: '',
  arboxAccountId: '',
  branchId: '',
  assigneeId: '',
  assigneeName: '',
  sourceId: '',
  sourceName: '',
  statusId: '',
  statusName: '',
  campaignOverride: '',
  commentOverride: '',
  isActive: true,
};

export default function RoutingPage() {
  const { toasts, addToast, removeToast } = useToast();
  const { t, formatSource } = useI18n();
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [accounts, setAccounts] = useState<ArboxAccount[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [lookups, setLookups] = useState<LookupSection[]>([]);
  const [lookupAccountId, setLookupAccountId] = useState('');
  const [loading, setLoading] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<RoutingRule | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const fieldOptions = useMemo(() => [
    { value: 'source', label: t('sourceCampaignNameManualLabel') },
    { value: 'campaign_name', label: t('campaignName') },
    { value: 'form_name', label: t('formName') },
    { value: 'city', label: t('city') },
    { value: 'selected_branch', label: t('selectedBranchUserInput') },
  ], [t]);

  const operatorOptions = useMemo(() => [
    { value: 'equals', label: t('equalsExactMatch') },
    { value: 'contains', label: t('contains') },
    { value: 'starts_with', label: t('startsWith') },
    { value: 'regex', label: t('regex') },
  ], [t]);

  const activeAccounts = accounts.filter(account => account.isActive);
  const selectableAccounts = accounts.filter(account => account.isActive || account.id === editing?.arboxAccountId);
  const accountOptions = selectableAccounts.map(account => ({
    value: account.id,
    label: account.isActive ? account.name : `${account.name} (${t('inactive')})`,
  }));
  const activeAccountIds = new Set(activeAccounts.map(account => account.id));
  const activeDestinationBranches = branches.filter(
    branch => branch.isActive && activeAccountIds.has(branch.arboxAccountId)
  );
  const branchOptions = branches
    .filter(branch => branch.arboxAccountId === form.arboxAccountId && (branch.isActive || branch.id === editing?.branchId))
    .map(branch => ({ value: branch.id, label: `${branch.name} (${branch.arboxBranchId})` }));

  const selectedBranch = branches.find(branch => branch.id === form.branchId);
  const selectedArboxLocationId = selectedBranch?.arboxBranchId || '';
  const users = lookups.find(section => section.key === 'users')?.items ?? [];
  const sources = lookups.find(section => section.key === 'sources')?.items ?? [];
  const statuses = lookups.find(section => section.key === 'statuses')?.items ?? [];

  const staffOptions = users
    .filter(user => {
      const locationId = user.locationId || String(user.raw?.location_id ?? '');
      const active = user.active || String(user.raw?.active ?? '');
      return (!selectedArboxLocationId || locationId === selectedArboxLocationId)
        && !['0', 'false', 'inactive'].includes(active.toLowerCase());
    })
    .map(user => ({ value: user.id, label: `${user.name} — ${user.id}` }));

  const sourceOptions = sources.map(source => ({ value: source.id, label: `${source.name} — ${source.id}` }));
  const statusOptions = statuses.map(status => ({ value: status.id, label: `${status.name} — ${status.id}` }));
  const accountDefaultOption = { value: '', label: t('useGlobalDefault') };
  const activeCampaignsByName = campaigns
    .filter(campaign => campaign.isActive && campaign.name)
    .filter((campaign, index, items) => items.findIndex(item => item.name === campaign.name) === index);
  const activeCampaignNames = activeCampaignsByName.map(campaign => campaign.name);
  const campaignOverrideOptions = [
    { value: '', label: t('keepIncomingCampaign') },
    ...activeCampaignsByName.map(campaign => ({
      value: campaign.name,
      label: `${campaign.name}${campaign.campaignId ? ` — ${campaign.campaignId}` : ''}${campaign.source ? ` — ${formatSource(campaign.source)}` : ''}`,
    })),
    ...(form.campaignOverride && !activeCampaignNames.includes(form.campaignOverride)
      ? [{ value: form.campaignOverride, label: `${form.campaignOverride} — ${t('existingCampaignValue')}` }]
      : []),
  ];

  const fetchData = async () => {
    setLoading(true);
    try {
      const responses = await Promise.all([
        fetch('/api/routing-rules', { cache: 'no-store' }),
        fetch('/api/branches', { cache: 'no-store' }),
        fetch('/api/arbox-accounts', { cache: 'no-store' }),
        fetch('/api/campaigns?includeLeadCounts=false', { cache: 'no-store' }),
      ]);
      const [rulesData, branchesData, accountsData, campaignsData] = await Promise.all(responses.map(response => response.json()));
      let failed = false;
      if (responses[0].ok && rulesData.success) setRules(rulesData.data ?? []); else failed = true;
      if (responses[1].ok && branchesData.success) setBranches(branchesData.data ?? []); else failed = true;
      if (responses[2].ok && accountsData.success) setAccounts(accountsData.data ?? []); else failed = true;
      if (responses[3].ok && campaignsData.success) setCampaigns(campaignsData.data ?? []);
      if (failed) addToast(t('networkError'), 'error');
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchLookups = async (accountId: string, showToast = false) => {
    if (!accountId) {
      setLookups([]);
      setLookupAccountId('');
      return;
    }
    setLookupLoading(true);
    try {
      const response = await fetch('/api/arbox/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId }),
      });
      const data = await response.json();
      setLookups(data.sections ?? []);
      setLookupAccountId(accountId);
      if (showToast) addToast(data.message || t('arboxOptionsLoaded'), data.success ? 'success' : 'error');
    } catch {
      if (showToast) addToast(t('failedToLoadArboxOptions'), 'error');
    } finally {
      setLookupLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  type TextKey = Exclude<keyof typeof EMPTY_FORM, 'isActive'>;
  const set = (key: TextKey) => (value: string) => setForm(current => ({ ...current, [key]: value }));

  const selectDestination = (
    idKey: 'assigneeId' | 'sourceId' | 'statusId',
    nameKey: 'assigneeName' | 'sourceName' | 'statusName',
    options: Array<{ value: string; label: string }>
  ) => (value: string) => {
    const selected = options.find(option => option.value === value);
    const name = selected ? selected.label.replace(new RegExp(`\\s+—\\s+${value}$`), '') : '';
    setForm(current => ({ ...current, [idKey]: value, [nameKey]: name }));
  };

  const handleAccountChange = (accountId: string) => {
    const firstBranch = branches.find(branch => branch.isActive && branch.arboxAccountId === accountId);
    setForm(current => ({
      ...current,
      arboxAccountId: accountId,
      branchId: firstBranch?.id ?? '',
      assigneeId: '',
      assigneeName: '',
      sourceId: '',
      sourceName: '',
      statusId: '',
      statusName: '',
    }));
    fetchLookups(accountId, false);
  };

  const handleBranchChange = (branchId: string) => {
    setForm(current => ({ ...current, branchId, assigneeId: '', assigneeName: '' }));
  };

  const openAdd = () => {
    const defaultAccount = activeAccounts.find(account => account.isDefault) ?? activeAccounts[0];
    const accountId = defaultAccount?.id ?? '';
    const firstBranch = branches.find(branch => branch.isActive && branch.arboxAccountId === accountId);
    setEditing(null);
    setForm({ ...EMPTY_FORM, arboxAccountId: accountId, branchId: firstBranch?.id ?? '' });
    setShowForm(true);
    fetchLookups(accountId, false);
  };

  const openEdit = (rule: RoutingRule) => {
    setEditing(rule);
    setForm({
      name: rule.name,
      priority: String(rule.priority),
      field: rule.field,
      operator: rule.operator,
      value: rule.value,
      arboxAccountId: rule.arboxAccountId,
      branchId: rule.branchId,
      assigneeId: rule.assigneeId || '',
      assigneeName: rule.assigneeName || '',
      sourceId: rule.sourceId || '',
      sourceName: rule.sourceName || '',
      statusId: rule.statusId || '',
      statusName: rule.statusName || '',
      campaignOverride: rule.campaignOverride || '',
      commentOverride: rule.commentOverride || '',
      isActive: rule.isActive,
    });
    setShowForm(true);
    fetchLookups(rule.arboxAccountId, false);
  };

  const handleSave = async () => {
    if (!form.name || !form.value || !form.arboxAccountId || !form.branchId) {
      addToast(t('nameValueAccountBranchRequired'), 'error');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(editing ? `/api/routing-rules/${editing.id}` : '/api/routing-rules', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        addToast(editing ? t('ruleUpdated') : t('ruleAdded'), 'success');
        setShowForm(false);
        await fetchData();
      } else {
        addToast(data.error || t('failedToSaveRule'), 'error');
      }
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(t('deleteRuleConfirm', { name }))) return;
    const response = await fetch(`/api/routing-rules/${id}`, { method: 'DELETE' });
    const data = await response.json();
    if (response.ok && data.success) addToast(t('ruleDeleted'), 'info');
    else addToast(data.error || t('failedToDelete'), 'error');
    await fetchData();
  };

  const handleToggle = async (rule: RoutingRule) => {
    const response = await fetch(`/api/routing-rules/${rule.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !rule.isActive }),
    });
    const data = await response.json();
    if (!response.ok || !data.success) addToast(data.error || t('failedToSaveRule'), 'error');
    await fetchData();
  };

  const selectedAccountLabel = accountOptions.find(option => option.value === form.arboxAccountId)?.label;
  const selectedStaffLabel = staffOptions.find(option => option.value === form.assigneeId)?.label;
  const selectedSourceLabel = sourceOptions.find(option => option.value === form.sourceId)?.label;
  const selectedStatusLabel = statusOptions.find(option => option.value === form.statusId)?.label;
  const refreshAccountId = form.arboxAccountId || activeAccounts.find(account => account.isDefault)?.id || activeAccounts[0]?.id || '';

  return (
    <div className="p-8 max-w-7xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/settings" className="text-sm text-slate-500 hover:text-slate-700">{t('backToSettings')}</Link>
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t('routingRules')}</h1>
            <p className="text-slate-500 text-sm mt-0.5">{t('routingRulesDescriptionLong')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => fetchLookups(refreshAccountId, true)} size="sm" loading={lookupLoading} disabled={!refreshAccountId}>{t('refreshArboxOptions')}</Button>
            <Button onClick={openAdd} size="sm" disabled={activeDestinationBranches.length === 0}>{t('addRule')}</Button>
          </div>
        </div>
        {activeAccounts.length === 0 && !loading && (
          <div className="mt-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2">
            {t('needArboxAccountBeforeRules')}{' '}<Link href="/settings/arbox-accounts" className="underline">{t('addArboxAccount')}</Link>
          </div>
        )}
        {activeAccounts.length > 0 && activeDestinationBranches.length === 0 && !loading && (
          <div className="mt-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2">
            {t('needBranchesBeforeRules')}{' '}<Link href="/settings/branches" className="underline">{t('addBranches')}</Link>
          </div>
        )}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 mb-5 text-sm text-blue-800">
        <p className="font-semibold mb-1">{t('howRoutingWorks')}</p>
        <p>{t('howRoutingWorksDescriptionFull')}</p>
        <p className="mt-2 font-mono text-xs bg-blue-100 rounded px-2 py-1 inline-block">{t('routingFormulaWithAccount')}</p>
      </div>

      {showForm && (
        <div className="bg-white border border-indigo-200 rounded-xl mb-5 shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">{editing ? t('editRule') : t('addRule')}</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">✕</button>
          </div>
          <div className="px-5 py-5 space-y-6">
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">{t('matchCondition')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormInput label={t('ruleName')} name="name" value={form.name} onChange={set('name')} placeholder="קמפיין פייסבוק חיפה" required />
                <FormInput label={t('priority')} name="priority" type="number" value={form.priority} onChange={set('priority')} hint={t('priorityHint')} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                <Select label={t('field')} name="field" value={form.field} onChange={set('field')} options={fieldOptions} />
                <Select label={t('operator')} name="operator" value={form.operator} onChange={set('operator')} options={operatorOptions} />
                <FormInput label={t('value')} name="value" value={form.value} onChange={set('value')} placeholder="חיפה" required hint={form.operator === 'regex' ? t('regexHint') : t('caseInsensitiveHint')} />
              </div>
            </section>

            <section className="border-t border-slate-100 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{t('arboxDestination')}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{t('arboxDestinationAccountHint')}</p>
                </div>
                {lookupLoading && <span className="text-xs text-slate-400">{t('loadingArboxOptions')}</span>}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select label={t('arboxAccount')} name="arboxAccountId" value={form.arboxAccountId} onChange={handleAccountChange} options={accountOptions} required />
                <Select label={t('targetBranch')} name="branchId" value={form.branchId} onChange={handleBranchChange} options={branchOptions} required />
                <Select label={t('targetTeamMember')} name="assigneeId" value={form.assigneeId} onChange={selectDestination('assigneeId', 'assigneeName', staffOptions)} options={[accountDefaultOption, ...staffOptions]} hint={selectedArboxLocationId ? (staffOptions.length ? t('staffFilteredByBranch') : t('noStaffForSelectedBranch')) : t('selectBranchFirst')} />
                <Select label={t('leadSource')} name="sourceId" value={form.sourceId} onChange={selectDestination('sourceId', 'sourceName', sourceOptions)} options={[accountDefaultOption, ...sourceOptions]} />
                <Select label={t('initialLeadStatus')} name="statusId" value={form.statusId} onChange={selectDestination('statusId', 'statusName', statusOptions)} options={[accountDefaultOption, ...statusOptions]} />
              </div>
              {lookupAccountId && lookupAccountId !== form.arboxAccountId && <p className="mt-2 text-xs text-amber-600">{t('loadingArboxOptions')}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <Select label={t('campaignOverride')} name="campaignOverride" value={form.campaignOverride} onChange={set('campaignOverride')} options={campaignOverrideOptions} hint={t('campaignOverrideManagedHint')} />
                <TextArea label={t('commentOverride')} name="commentOverride" value={form.commentOverride} onChange={set('commentOverride')} placeholder={t('commentOverridePlaceholder')} rows={3} hint={t('commentOverrideHint')} />
              </div>
            </section>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.isActive} onChange={event => setForm(current => ({ ...current, isActive: event.target.checked }))} className="w-4 h-4 accent-indigo-600" />
              {t('active')}
            </label>

            {form.field && form.operator && form.value && (
              <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-600 border border-slate-200 font-mono leading-6">
                <div>{t('routingConditionSummary', { field: form.field, operator: form.operator, value: form.value })}</div>
                <div>→ {selectedAccountLabel || t('selectArboxAccount')} / {branchOptions.find(option => option.value === form.branchId)?.label ?? t('noBranchSelected')} / {selectedStaffLabel || t('useGlobalDefault')} / {selectedSourceLabel || t('useGlobalDefault')} / {selectedStatusLabel || t('useGlobalDefault')}</div>
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <Button onClick={handleSave} loading={saving} size="sm">{editing ? t('updateRule') : t('addRule')}</Button>
              <Button variant="secondary" size="sm" onClick={() => setShowForm(false)} disabled={saving}>{t('cancel')}</Button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm">{t('loadingRules')}</div>
        ) : rules.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-slate-400 text-sm mb-3">{t('noRoutingRulesYet')}</p>
            {activeDestinationBranches.length > 0 && <Button onClick={openAdd} size="sm">{t('addFirstRule')}</Button>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1320px] text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {[t('priority'), t('name'), t('condition'), t('arboxAccount'), t('targetBranch'), t('targetTeamMember'), t('leadSource'), t('initialLeadStatus'), t('status'), t('actions')].map(header => (
                    <th key={header} className="text-right px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide whitespace-nowrap">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {rules.map(rule => (
                  <tr key={rule.id} className={`hover:bg-slate-50 ${!rule.isActive ? 'opacity-50' : ''}`}>
                    <td className="px-4 py-3 font-mono text-slate-600 font-bold">{rule.priority}</td>
                    <td className="px-4 py-3 font-medium text-slate-900"><div>{rule.name}</div>{rule.campaignOverride && <div className="text-xs text-slate-400 mt-0.5">{t('campaign')}: {rule.campaignOverride}</div>}</td>
                    <td className="px-4 py-3"><code className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded font-mono whitespace-nowrap">{rule.field} {rule.operator} &quot;{rule.value}&quot;</code></td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{rule.arboxAccount?.name || '—'}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap"><div>{rule.branch?.name}</div><div className="text-xs text-slate-400 font-mono">{rule.branch?.arboxBranchId}</div></td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap"><div>{rule.assigneeName || t('useGlobalDefault')}</div>{rule.assigneeId && <div className="text-xs text-slate-400 font-mono">{rule.assigneeId}</div>}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap"><div>{rule.sourceName || t('useGlobalDefault')}</div>{rule.sourceId && <div className="text-xs text-slate-400 font-mono">{rule.sourceId}</div>}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap"><div>{rule.statusName || t('useGlobalDefault')}</div>{rule.statusId && <div className="text-xs text-slate-400 font-mono">{rule.statusId}</div>}</td>
                    <td className="px-4 py-3"><button onClick={() => handleToggle(rule)} className={`text-xs px-2 py-0.5 rounded-full font-medium border transition-colors ${rule.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}`}>{rule.isActive ? t('active') : t('inactive')}</button></td>
                    <td className="px-4 py-3"><div className="flex items-center gap-2"><button onClick={() => openEdit(rule)} className="text-xs text-indigo-600 hover:text-indigo-700 border border-indigo-200 px-2 py-1 rounded">{t('edit')}</button><button onClick={() => handleDelete(rule.id, rule.name)} className="text-xs text-red-500 hover:text-red-700 border border-red-200 px-2 py-1 rounded">{t('delete')}</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
