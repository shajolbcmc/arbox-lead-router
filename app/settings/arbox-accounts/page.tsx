'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

const MASK = '••••••••';

interface ArboxAccount {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  authType: string;
  headerName: string;
  endpoint: string;
  defaultSourceId: string;
  defaultStatusId: string;
  defaultAssigneeId: string;
  allowSms: string;
  allowEmail: string;
  isActive: boolean;
  isDefault: boolean;
  createdAt: string;
  _count?: { branches: number; routingRules: number; leads: number };
}

interface LookupItem {
  id: string;
  name: string;
  locationId?: string;
  role?: string;
}

interface LookupSection {
  key: string;
  title: string;
  endpoint: string;
  success: boolean;
  message?: string;
  items: LookupItem[];
}

const EMPTY_FORM = {
  name: '',
  baseUrl: 'https://arboxserver.arboxapp.com/api/public/v3',
  apiKey: '',
  authType: 'api-key',
  headerName: 'api-key',
  endpoint: '/leads',
  defaultSourceId: '',
  defaultStatusId: '',
  defaultAssigneeId: '',
  allowSms: 'yes',
  allowEmail: 'yes',
  isActive: true,
  isDefault: false,
};

export default function ArboxAccountsPage() {
  const { t } = useI18n();
  const { toasts, addToast, removeToast } = useToast();
  const [accounts, setAccounts] = useState<ArboxAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [lookupId, setLookupId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ArboxAccount | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [lookups, setLookups] = useState<LookupSection[]>([]);
  const [lookupAccountName, setLookupAccountName] = useState('');

  const authOptions = useMemo(() => [
    { value: 'api-key', label: t('apiKeyHeader') },
    { value: 'bearer', label: t('bearerToken') },
    { value: 'custom', label: t('customHeaderName') },
  ], [t]);

  const fetchAccounts = async () => {
    try {
      const response = await fetch('/api/arbox-accounts', { cache: 'no-store' });
      const data = await response.json();
      if (response.ok && data.success) setAccounts(data.data ?? []);
      else addToast(data.error || t('failedToLoadArboxAccounts'), 'error');
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAccounts(); }, []);

  type TextKey = Exclude<keyof typeof EMPTY_FORM, 'isActive' | 'isDefault'>;
  const set = (key: TextKey) => (value: string) => setForm(current => ({ ...current, [key]: value }));

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, isDefault: accounts.length === 0 });
    setShowForm(true);
  };

  const openEdit = (account: ArboxAccount) => {
    setEditing(account);
    setForm({
      name: account.name,
      baseUrl: account.baseUrl,
      apiKey: account.apiKey,
      authType: account.authType,
      headerName: account.headerName,
      endpoint: account.endpoint,
      defaultSourceId: account.defaultSourceId,
      defaultStatusId: account.defaultStatusId,
      defaultAssigneeId: account.defaultAssigneeId,
      allowSms: account.allowSms,
      allowEmail: account.allowEmail,
      isActive: account.isActive,
      isDefault: account.isDefault,
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.baseUrl || !form.apiKey) {
      addToast(t('arboxAccountRequiredFields'), 'error');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(editing ? `/api/arbox-accounts/${editing.id}` : '/api/arbox-accounts', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        addToast(editing ? t('arboxAccountUpdated') : t('arboxAccountAdded'), 'success');
        setShowForm(false);
        await fetchAccounts();
      } else {
        addToast(data.error || t('failedToSaveArboxAccount'), 'error');
      }
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async (account: ArboxAccount) => {
    setTestingId(account.id);
    try {
      const response = await fetch(`/api/arbox-accounts/${account.id}/test`, { method: 'POST' });
      const data = await response.json();
      addToast(data.message || t('testRequestFailed'), data.success ? 'success' : 'error');
    } catch {
      addToast(t('testRequestFailed'), 'error');
    } finally {
      setTestingId(null);
    }
  };

  const loadLookups = async (account: ArboxAccount) => {
    setLookupId(account.id);
    setLookups([]);
    try {
      const response = await fetch('/api/arbox/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: account.id }),
      });
      const data = await response.json();
      setLookups(data.sections ?? []);
      setLookupAccountName(data.accountName || account.name);
      addToast(data.message || t('arboxOptionsLoaded'), data.success ? 'success' : 'error');
    } catch {
      addToast(t('failedToLoadArboxOptions'), 'error');
    } finally {
      setLookupId(null);
    }
  };

  const handleDelete = async (account: ArboxAccount) => {
    if (!confirm(t('deleteArboxAccountConfirm', { name: account.name }))) return;
    setDeletingId(account.id);
    try {
      const response = await fetch(`/api/arbox-accounts/${account.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (response.ok && data.success) {
        addToast(t('arboxAccountDeleted'), 'info');
        await fetchAccounts();
      } else {
        addToast(data.error || t('failedToDelete'), 'error');
      }
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-8 max-w-5xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/settings" className="text-sm text-slate-500 hover:text-slate-700">{t('backToSettings')}</Link>
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t('arboxAccounts')}</h1>
            <p className="text-slate-500 text-sm mt-0.5">{t('arboxAccountsDescription')}</p>
          </div>
          <Button onClick={openAdd} size="sm">{t('addArboxAccount')}</Button>
        </div>
      </div>

      {showForm && (
        <div className="bg-white border border-indigo-200 rounded-xl mb-5">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">{editing ? t('editArboxAccount') : t('addArboxAccount')}</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600 text-lg leading-none">✕</button>
          </div>
          <div className="px-5 py-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormInput label={t('arboxAccountName')} name="accountName" value={form.name} onChange={set('name')} placeholder="חשבון ארבוקס מרכז" required />
              <FormInput label={t('apiBaseUrl')} name="baseUrl" value={form.baseUrl} onChange={set('baseUrl')} placeholder="https://arboxserver.arboxapp.com/api/public/v3" required />
              <Select label={t('authType')} name="authType" value={form.authType} onChange={set('authType')} options={authOptions} />
              {(form.authType === 'api-key' || form.authType === 'custom') && (
                <FormInput label={t('headerName')} name="headerName" value={form.headerName} onChange={set('headerName')} placeholder="api-key" />
              )}
              <FormInput label={t('apiKeyToken')} name="apiKey" value={form.apiKey} onChange={set('apiKey')} placeholder={form.apiKey === MASK ? MASK : t('apiKeyPlaceholder')} masked required />
              <FormInput label={t('leadCreateEndpoint')} name="endpoint" value={form.endpoint} onChange={set('endpoint')} placeholder="/leads" required />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormInput label={t('arboxDefaultSourceId')} name="defaultSourceId" value={form.defaultSourceId} onChange={set('defaultSourceId')} placeholder="6069" />
              <FormInput label={t('arboxDefaultStatusId')} name="defaultStatusId" value={form.defaultStatusId} onChange={set('defaultStatusId')} placeholder="6202" />
              <FormInput label={t('arboxDefaultAssigneeId')} name="defaultAssigneeId" value={form.defaultAssigneeId} onChange={set('defaultAssigneeId')} placeholder="1234" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select label={t('arboxAllowSms')} name="allowSms" value={form.allowSms} onChange={set('allowSms')} options={[{ value: 'yes', label: t('yes') }, { value: 'no', label: t('no') }]} />
              <Select label={t('arboxAllowEmail')} name="allowEmail" value={form.allowEmail} onChange={set('allowEmail')} options={[{ value: 'yes', label: t('yes') }, { value: 'no', label: t('no') }]} />
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.isActive} onChange={event => setForm(current => ({ ...current, isActive: event.target.checked }))} className="w-4 h-4 accent-indigo-600" />
                {t('active')}
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.isDefault} onChange={event => setForm(current => ({ ...current, isDefault: event.target.checked }))} className="w-4 h-4 accent-indigo-600" />
                {t('defaultArboxAccount')}
              </label>
            </div>

            <div className="flex gap-3 pt-1">
              <Button onClick={handleSave} loading={saving} size="sm">{editing ? t('save') : t('addArboxAccount')}</Button>
              <Button variant="secondary" size="sm" onClick={() => setShowForm(false)} disabled={saving}>{t('cancel')}</Button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm">{t('loading')}</div>
        ) : accounts.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-slate-400 text-sm mb-3">{t('noArboxAccounts')}</p>
            <Button onClick={openAdd} size="sm">{t('addArboxAccount')}</Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {[t('arboxAccountName'), t('apiBaseUrl'), t('linkedData'), t('status'), t('actions')].map(header => (
                    <th key={header} className="text-right px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {accounts.map(account => (
                  <tr key={account.id} className={!account.isActive ? 'opacity-50' : ''}>
                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-900">{account.name}</div>
                      {account.isDefault && <div className="text-xs text-indigo-600 mt-0.5">{t('defaultArboxAccount')}</div>}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-600" dir="ltr">{account.baseUrl}</td>
                    <td className="px-5 py-4 text-xs text-slate-600">
                      {t('linkedCounts', {
                        branches: account._count?.branches ?? 0,
                        rules: account._count?.routingRules ?? 0,
                        leads: account._count?.leads ?? 0,
                      })}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium border ${account.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                        {account.isActive ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => testConnection(account)} loading={testingId === account.id}>{t('testConnection')}</Button>
                        <Button variant="secondary" size="sm" onClick={() => loadLookups(account)} loading={lookupId === account.id}>{t('fetchArboxIds')}</Button>
                        <button onClick={() => openEdit(account)} className="text-xs text-indigo-600 hover:text-indigo-700 border border-indigo-200 px-2 py-1 rounded">{t('edit')}</button>
                        <button onClick={() => handleDelete(account)} disabled={deletingId === account.id} className="text-xs text-red-500 hover:text-red-700 border border-red-200 px-2 py-1 rounded disabled:opacity-50">{deletingId === account.id ? '...' : t('delete')}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {lookups.length > 0 && (
        <div className="mt-6 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">{t('arboxDataForAccount', { name: lookupAccountName })}</h2>
          </div>
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {lookups.map(section => (
              <div key={section.key} className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-slate-800">{section.title}</div>
                    <div className="text-xs font-mono text-slate-400" dir="ltr">{section.endpoint}</div>
                  </div>
                  <span className={`text-xs ${section.success ? 'text-emerald-600' : 'text-red-600'}`}>{section.success ? `${section.items.length}` : section.message || t('lookupFailed')}</span>
                </div>
                <div className="max-h-56 overflow-auto">
                  {section.items.length ? section.items.slice(0, 100).map((item, index) => (
                    <div key={`${section.key}-${item.id}-${index}`} className="px-3 py-2 border-t border-slate-100 first:border-t-0 text-xs flex justify-between gap-3">
                      <span className="text-slate-700">{item.name}</span>
                      <span className="font-mono text-slate-500">{item.id}</span>
                    </div>
                  )) : <div className="px-3 py-3 text-xs text-slate-500">{t('lookupNoRecords')}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
