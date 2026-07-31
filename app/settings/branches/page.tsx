'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

interface ArboxAccountSummary {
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
  arboxAccount: ArboxAccountSummary;
  isActive: boolean;
  createdAt: string;
}

const EMPTY = { name: '', arboxBranchId: '', arboxAccountId: '', isActive: true };

export default function BranchesPage() {
  const { toasts, addToast, removeToast } = useToast();
  const { t, dateLocale } = useI18n();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [accounts, setAccounts] = useState<ArboxAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState(EMPTY);

  const activeAccounts = accounts.filter(account => account.isActive);
  const selectableAccounts = accounts.filter(account => account.isActive || account.id === editing?.arboxAccountId);
  const accountOptions = selectableAccounts.map(account => ({
    value: account.id,
    label: account.isActive ? account.name : `${account.name} (${t('inactive')})`,
  }));

  const fetchData = async () => {
    setLoading(true);
    try {
      const [branchesResponse, accountsResponse] = await Promise.all([
        fetch('/api/branches', { cache: 'no-store' }),
        fetch('/api/arbox-accounts', { cache: 'no-store' }),
      ]);
      const [branchesData, accountsData] = await Promise.all([
        branchesResponse.json(),
        accountsResponse.json(),
      ]);
      if (branchesResponse.ok && branchesData.success) setBranches(branchesData.data ?? []);
      else addToast(branchesData.error || t('networkError'), 'error');
      if (accountsResponse.ok && accountsData.success) setAccounts(accountsData.data ?? []);
      else addToast(accountsData.error || t('failedToLoadArboxAccounts'), 'error');
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const set = (key: 'name' | 'arboxBranchId' | 'arboxAccountId') => (value: string) =>
    setForm(current => ({ ...current, [key]: value }));

  const openAdd = () => {
    const defaultAccount = activeAccounts.find(account => account.isDefault) ?? activeAccounts[0];
    setEditing(null);
    setForm({ ...EMPTY, arboxAccountId: defaultAccount?.id ?? '' });
    setShowForm(true);
  };

  const openEdit = (branch: Branch) => {
    setEditing(branch);
    setForm({
      name: branch.name,
      arboxBranchId: branch.arboxBranchId,
      arboxAccountId: branch.arboxAccountId,
      isActive: branch.isActive,
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.arboxBranchId || !form.arboxAccountId) {
      addToast(t('branchAccountNameAndIdRequired'), 'error');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(editing ? `/api/branches/${editing.id}` : '/api/branches', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        addToast(editing ? t('branchUpdated') : t('branchAdded'), 'success');
        setShowForm(false);
        await fetchData();
      } else {
        addToast(data.error || t('failedToSaveBranch'), 'error');
      }
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(t('deleteBranchConfirm', { name }))) return;
    setDeleting(id);
    try {
      const response = await fetch(`/api/branches/${id}`, { method: 'DELETE' });
      const data = await response.json();
      if (response.ok && data.success) {
        addToast(t('branchDeleted'), 'info');
        await fetchData();
      } else {
        addToast(data.error || t('failedToDelete'), 'error');
      }
    } catch {
      addToast(t('networkError'), 'error');
    } finally {
      setDeleting(null);
    }
  };

  const handleToggle = async (branch: Branch) => {
    const response = await fetch(`/api/branches/${branch.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !branch.isActive }),
    });
    const data = await response.json();
    if (!response.ok || !data.success) addToast(data.error || t('failedToSaveBranch'), 'error');
    await fetchData();
  };

  return (
    <div className="p-8 max-w-4xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/settings" className="text-sm text-slate-500 hover:text-slate-700">{t('backToSettings')}</Link>
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t('branchManager')}</h1>
            <p className="text-slate-500 text-sm mt-0.5">{t('manageBranchesDescription')}</p>
          </div>
          <Button onClick={openAdd} size="sm" disabled={activeAccounts.length === 0}>{t('addBranch')}</Button>
        </div>
        {activeAccounts.length === 0 && !loading && (
          <div className="mt-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2">
            {t('needArboxAccountBeforeBranches')}{' '}
            <Link href="/settings/arbox-accounts" className="underline">{t('addArboxAccount')}</Link>
          </div>
        )}
      </div>

      {showForm && (
        <div className="bg-white border border-indigo-200 rounded-xl mb-5">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">{editing ? t('editBranch') : t('addBranch')}</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600 text-lg leading-none">✕</button>
          </div>
          <div className="px-5 py-4 space-y-4">
            <Select
              label={t('arboxAccount')}
              name="arboxAccountId"
              value={form.arboxAccountId}
              onChange={set('arboxAccountId')}
              options={accountOptions}
              hint={editing ? t('branchAccountChangeHint') : undefined}
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput label={t('branchName')} name="name" value={form.name} onChange={set('name')} placeholder="תל אביב" required />
              <FormInput label={t('arboxBranchAccountId')} name="arboxBranchId" value={form.arboxBranchId} onChange={set('arboxBranchId')} placeholder="123" hint={t('arboxBranchIdHint')} required />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.isActive} onChange={event => setForm(current => ({ ...current, isActive: event.target.checked }))} className="w-4 h-4 accent-indigo-600" />
              {t('active')}
            </label>
            <div className="flex gap-3 pt-1">
              <Button onClick={handleSave} loading={saving} size="sm">{editing ? t('updateBranch') : t('addBranch')}</Button>
              <Button variant="secondary" size="sm" onClick={() => setShowForm(false)} disabled={saving}>{t('cancel')}</Button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm">{t('loadingBranches')}</div>
        ) : branches.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-slate-400 text-sm mb-3">{t('noBranchesConfigured')}</p>
            {activeAccounts.length > 0 && <Button onClick={openAdd} size="sm">{t('addFirstBranch')}</Button>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {[t('arboxAccount'), t('branchName'), t('arboxId'), t('status'), t('created'), t('actions')].map(header => (
                    <th key={header} className="text-right px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {branches.map(branch => (
                  <tr key={branch.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-slate-700">{branch.arboxAccount?.name || '—'}</td>
                    <td className="px-5 py-3 font-medium text-slate-900">{branch.name}</td>
                    <td className="px-5 py-3 font-mono text-slate-600 text-xs">{branch.arboxBranchId}</td>
                    <td className="px-5 py-3">
                      <button onClick={() => handleToggle(branch)} className={`text-xs px-2 py-0.5 rounded-full font-medium border transition-colors ${branch.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}`}>
                        {branch.isActive ? t('active') : t('inactive')}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-slate-400 text-xs">{new Date(branch.createdAt).toLocaleDateString(dateLocale)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <button onClick={() => openEdit(branch)} className="text-xs text-indigo-600 hover:text-indigo-700 border border-indigo-200 px-2 py-1 rounded">{t('edit')}</button>
                        <button onClick={() => handleDelete(branch.id, branch.name)} disabled={deleting === branch.id} className="text-xs text-red-500 hover:text-red-700 border border-red-200 px-2 py-1 rounded disabled:opacity-50">{deleting === branch.id ? '...' : t('delete')}</button>
                      </div>
                    </td>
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
