// app/leads/page.tsx
'use client';

import { type FormEvent, Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import LeadExportActions from '@/components/leads/LeadExportActions';
import LeadImportExport from '@/components/leads/LeadImportExport';
import { useI18n } from '@/lib/i18n/useI18n';

interface Lead {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  source: string;
  campaignName: string;
  formName: string;
  city: string;
  resolvedArboxAccountId: string | null;
  resolvedArboxAccountName: string;
  resolvedBranchId: string;
  resolvedBranchName: string;
  purchased: boolean;
  purchaseStatus: string;
  purchaseAmount: string | null;
  courseId: string | null;
  courseName: string;
  status: string;
  errorMessage: string;
  createdAt: string;
  updatedAt: string;
}

interface Course {
  id: string;
  name: string;
  isActive: boolean;
}

interface ArboxAccount {
  id: string;
  name: string;
  isActive: boolean;
}

interface ManagedCampaign {
  id: string;
  name: string;
  campaignId: string;
  source: string;
  isActive: boolean;
}

const STATUSES = ['', 'sent', 'failed', 'duplicate', 'invalid', 'pending'];
const SOURCES = ['', 'facebook', 'website', 'manual', 'landing_page', 'unknown'];
const PURCHASE_STATUSES = ['', 'in_progress', 'purchased', 'not_relevant'];

function maskPhone(phone: string): string {
  const value = phone.trim();
  if (value.length <= 5) return value;
  return `${value.slice(0, 3)}••••${value.slice(-2)}`;
}

function maskEmail(email: string): string {
  const value = email.trim();
  const separator = value.indexOf('@');
  if (separator <= 0) return value.length <= 4 ? value : `${value.slice(0, 2)}•••`;

  const local = value.slice(0, separator);
  const domain = value.slice(separator);
  const visibleLocal = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visibleLocal}•••${domain}`;
}

function LeadsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const { t, formatStatus, formatSource, formatOperationalMessage, dateLocale } = useI18n();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [savingPurchases, setSavingPurchases] = useState<Record<string, boolean>>({});
  const [purchaseDrafts, setPurchaseDrafts] = useState<Record<string, string>>({});
  const [courses, setCourses] = useState<Course[]>([]);
  const [accounts, setAccounts] = useState<ArboxAccount[]>([]);
  const [campaigns, setCampaigns] = useState<ManagedCampaign[]>([]);

  const status = searchParams.get('status') ?? '';
  const source = searchParams.get('source') ?? '';
  const courseId = searchParams.get('courseId') ?? '';
  const arboxAccountId = searchParams.get('arboxAccountId') ?? '';
  const managedCampaignId = searchParams.get('managedCampaignId') ?? '';
  const purchaseStatus = searchParams.get('purchaseStatus') ?? '';
  const query = searchParams.get('q') ?? '';
  const sort = searchParams.get('sort') === 'oldest' ? 'oldest' : 'newest';
  const page = Math.max(parseInt(searchParams.get('page') ?? '1') || 1, 1);
  const [searchDraft, setSearchDraft] = useState(query);

  useEffect(() => setSearchDraft(query), [query]);

  const purchaseStatusLabel = (value: string) => {
    if (value === 'purchased') return t('purchasePurchased');
    if (value === 'not_relevant') return t('purchaseNotRelevant');
    return t('purchaseInProgress');
  };

  const fetchLeads = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (source) params.set('source', source);
    if (courseId) params.set('courseId', courseId);
    if (arboxAccountId) params.set('arboxAccountId', arboxAccountId);
    if (managedCampaignId) params.set('managedCampaignId', managedCampaignId);
    if (purchaseStatus) params.set('purchaseStatus', purchaseStatus);
    if (query) params.set('q', query);
    if (sort === 'oldest') params.set('sort', 'oldest');
    params.set('page', String(page));
    params.set('limit', '25');

    fetch(`/api/leads?${params}`)
      .then(r => r.json())
      .then(d => {
        const nextLeads = d.data ?? [];
        setLeads(nextLeads);
        setPurchaseDrafts(Object.fromEntries(
          nextLeads.map((lead: Lead) => [lead.id, lead.purchaseAmount ?? ''])
        ));
        setTotal(d.total ?? 0);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [status, source, courseId, arboxAccountId, managedCampaignId, purchaseStatus, query, sort, page]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);
  useEffect(() => {
    Promise.all([
      fetch('/api/courses', { cache: 'no-store' }).then(response => response.json()),
      fetch('/api/arbox-accounts', { cache: 'no-store' }).then(response => response.json()),
      fetch('/api/campaigns?includeLeadCounts=false', { cache: 'no-store' }).then(response => response.json()),
    ])
      .then(([courseResult, accountResult, campaignResult]) => {
        setCourses(courseResult.data ?? []);
        setAccounts(accountResult.data ?? []);
        setCampaigns(campaignResult.data ?? []);
      })
      .catch(() => {
        setCourses([]);
        setAccounts([]);
        setCampaigns([]);
      });
  }, []);

  const setFilter = (key: string, val: string) => {
    const p = new URLSearchParams(searchParams.toString());
    if (val) p.set(key, val); else p.delete(key);
    if (key !== 'page') p.delete('page');
    router.push(`/leads?${p}`);
  };

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    setFilter('q', searchDraft.trim());
  };

  const handleRetry = async (id: string) => {
    setRetrying(id);
    try {
      const res = await fetch(`/api/leads/${id}/retry`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        addToast(t('leadResent'), 'success');
        fetchLeads();
      } else {
        addToast(formatOperationalMessage(data.message || t('retryFailed')), 'error');
      }
    } finally {
      setRetrying(null);
    }
  };

  const handleMarkStatus = async (id: string, newStatus: string) => {
    await fetch(`/api/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
    addToast(t('markedAs', { status: formatStatus(newStatus) }), 'info');
    fetchLeads();
  };

  const updatePurchase = async (
    leadId: string,
    field: 'purchaseStatus' | 'purchaseAmount',
    payload: { purchaseStatus?: string; purchaseAmount?: string | null }
  ) => {
    const currentLead = leads.find(lead => lead.id === leadId);
    const savingKey = `${leadId}:${field}`;
    setSavingPurchases(current => ({ ...current, [savingKey]: true }));
    try {
      const response = await fetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (field === 'purchaseAmount' && currentLead) {
          setPurchaseDrafts(current => ({ ...current, [leadId]: currentLead.purchaseAmount ?? '' }));
        }
        addToast(result.error || t('purchaseUpdateFailed'), 'error');
        return;
      }

      const updated = result.data as Lead;
      setLeads(current => current.map(lead => lead.id === leadId ? { ...lead, ...updated } : lead));
      setPurchaseDrafts(current => ({ ...current, [leadId]: updated.purchaseAmount ?? '' }));
      addToast(t('purchaseUpdated'), 'success');
    } catch {
      if (field === 'purchaseAmount' && currentLead) {
        setPurchaseDrafts(current => ({ ...current, [leadId]: currentLead.purchaseAmount ?? '' }));
      }
      addToast(t('purchaseUpdateFailed'), 'error');
    } finally {
      setSavingPurchases(current => {
        const next = { ...current };
        delete next[savingKey];
        return next;
      });
    }
  };

  const savePurchaseAmount = (lead: Lead) => {
    const draft = (purchaseDrafts[lead.id] ?? '').trim();
    const current = lead.purchaseAmount ?? '';
    if (draft === current) return;
    updatePurchase(lead.id, 'purchaseAmount', { purchaseAmount: draft || null });
  };

  const hasFilters = Boolean(
    status || source || courseId || arboxAccountId || managedCampaignId || purchaseStatus || query || sort === 'oldest'
  );

  return (
    <div className="p-8">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('leads')}</h1>
          <p className="text-slate-500 text-sm mt-0.5">{total.toLocaleString()} {t('total')}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <LeadImportExport onImported={fetchLeads} addToast={addToast} />
          <LeadExportActions
            status={status}
            source={source}
            courseId={courseId}
            arboxAccountId={arboxAccountId}
            managedCampaignId={managedCampaignId}
            purchaseStatus={purchaseStatus}
            query={query}
            sort={sort}
            disabled={loading || total === 0}
          />
          <Link
            href="/leads/new"
            className="text-sm bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors font-medium"
          >
            + {t('newLead')}
          </Link>
        </div>
      </div>

      <div className="flex gap-3 mb-5 flex-wrap items-center">
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <input
            type="search"
            value={searchDraft}
            onChange={event => setSearchDraft(event.target.value)}
            placeholder={t('searchLeadsPlaceholder')}
            aria-label={t('searchLeads')}
            className="w-[250px] max-w-full text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <button
            type="submit"
            className="text-sm text-slate-700 border border-slate-200 bg-white px-3 py-1.5 rounded-lg hover:bg-slate-50"
          >
            {t('search')}
          </button>
        </form>

        <select
          value={status}
          onChange={e => setFilter('status', e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          {STATUSES.map(s => <option key={s} value={s}>{s ? `${t('status')}: ${formatStatus(s)}` : t('allStatuses')}</option>)}
        </select>

        <select
          value={source}
          onChange={e => setFilter('source', e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          {SOURCES.map(s => <option key={s} value={s}>{s ? `${t('source')}: ${formatSource(s)}` : t('allSources')}</option>)}
        </select>

        <select
          value={managedCampaignId}
          onChange={e => setFilter('managedCampaignId', e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          <option value="">{t('allCampaigns')}</option>
          {campaigns.map(campaign => (
            <option key={campaign.id} value={campaign.id}>
              {campaign.isActive ? campaign.name : `${campaign.name} — ${t('inactive')}`}
            </option>
          ))}
        </select>

        <select
          value={courseId}
          onChange={e => setFilter('courseId', e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          <option value="">{t('allCourses')}</option>
          {courses.map(course => (
            <option key={course.id} value={course.id}>
              {course.isActive ? course.name : `${course.name} — ${t('inactive')}`}
            </option>
          ))}
        </select>

        <select
          value={arboxAccountId}
          onChange={e => setFilter('arboxAccountId', e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          <option value="">{t('allArboxAccounts')}</option>
          {accounts.map(account => (
            <option key={account.id} value={account.id}>
              {account.isActive ? account.name : `${account.name} — ${t('inactive')}`}
            </option>
          ))}
        </select>

        <select
          value={purchaseStatus}
          onChange={e => setFilter('purchaseStatus', e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          {PURCHASE_STATUSES.map(value => (
            <option key={value} value={value}>
              {value ? purchaseStatusLabel(value) : t('allPurchaseStatuses')}
            </option>
          ))}
        </select>

        <select
          value={sort}
          onChange={e => setFilter('sort', e.target.value === 'oldest' ? 'oldest' : '')}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          <option value="newest">{t('sortNewest')}</option>
          <option value="oldest">{t('sortOldest')}</option>
        </select>

        {hasFilters && (
          <button
            onClick={() => router.push('/leads')}
            className="text-sm text-slate-500 hover:text-slate-700 border border-slate-200 bg-white px-3 py-1.5 rounded-lg"
          >
            {t('clearFilters')}
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-sm">{t('loadingLeads')}</div>
        ) : leads.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-sm">
            {t('noLeadsFound')} <Link href="/leads/new" className="text-indigo-600 hover:underline">{t('addOneManually')}</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {[t('name'), t('phone'), t('email'), t('course'), t('arboxAccount'), t('branch'), t('source'), t('purchase'), t('purchaseAmount'), t('status'), t('error'), t('date'), t('actions')].map(h => (
                    <th key={h} className="text-left px-2.5 py-2 text-xs font-medium text-slate-500 uppercase tracking-wide whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {leads.map(lead => (
                  <tr key={lead.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-2.5 py-2 font-medium text-slate-900 whitespace-nowrap">{lead.fullName}</td>
                    <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">
                      <span title={lead.phone} tabIndex={0} aria-label={lead.phone} className="cursor-help outline-none focus:text-slate-900">
                        {maskPhone(lead.phone)}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 text-slate-500 max-w-[145px] truncate">
                      <span title={lead.email} tabIndex={0} aria-label={lead.email} className="cursor-help outline-none focus:text-slate-900">
                        {maskEmail(lead.email)}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap max-w-[140px] truncate" title={lead.courseName}>
                      {lead.courseName || '—'}
                    </td>
                    <td className="px-2.5 py-2 text-slate-500 whitespace-nowrap max-w-[140px] truncate" title={lead.resolvedArboxAccountName}>
                      {lead.resolvedArboxAccountName || '—'}
                    </td>
                    <td className="px-2.5 py-2 text-slate-500 whitespace-nowrap">{lead.resolvedBranchName || '—'}</td>
                    <td className="px-2.5 py-2">
                      <span className="bg-slate-100 text-slate-600 text-xs px-2 py-0.5 rounded">{formatSource(lead.source)}</span>
                    </td>
                    <td className="px-2.5 py-2">
                      <select
                        value={lead.purchaseStatus || (lead.purchased ? 'purchased' : 'in_progress')}
                        onChange={event => updatePurchase(lead.id, 'purchaseStatus', { purchaseStatus: event.target.value })}
                        disabled={Object.keys(savingPurchases).some(key => key.startsWith(`${lead.id}:`))}
                        aria-label={t('purchaseForLead', { name: lead.fullName })}
                        className="w-[110px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:opacity-60"
                      >
                        <option value="in_progress">{t('purchaseInProgress')}</option>
                        <option value="purchased">{t('purchasePurchased')}</option>
                        <option value="not_relevant">{t('purchaseNotRelevant')}</option>
                      </select>
                    </td>
                    <td className="px-2.5 py-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={purchaseDrafts[lead.id] ?? ''}
                        onChange={event => setPurchaseDrafts(current => ({ ...current, [lead.id]: event.target.value }))}
                        onBlur={() => savePurchaseAmount(lead)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') event.currentTarget.blur();
                        }}
                        disabled={(lead.purchaseStatus || (lead.purchased ? 'purchased' : 'in_progress')) !== 'purchased' || Object.keys(savingPurchases).some(key => key.startsWith(`${lead.id}:`))}
                        placeholder="0.00"
                        aria-label={t('purchaseAmountForLead', { name: lead.fullName })}
                        dir="ltr"
                        className="w-[92px] rounded border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50 disabled:text-slate-400"
                      />
                    </td>
                    <td className="px-2.5 py-2"><StatusBadge status={lead.status} /></td>
                    <td className="px-2.5 py-2 text-red-500 text-xs max-w-[130px] truncate" title={formatOperationalMessage(lead.errorMessage)}>
                      {lead.errorMessage ? formatOperationalMessage(lead.errorMessage) : '—'}
                    </td>
                    <td className="px-2.5 py-2 text-slate-400 whitespace-nowrap text-xs">
                      {new Date(lead.createdAt).toLocaleDateString(dateLocale)}
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <Link
                          href={`/leads/${lead.id}`}
                          className="text-xs text-indigo-600 hover:text-indigo-700 border border-indigo-200 px-2 py-1 rounded"
                        >
                          {t('view')}
                        </Link>
                        {lead.status === 'failed' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={retrying === lead.id}
                            onClick={() => handleRetry(lead.id)}
                          >
                            {t('retry')}
                          </Button>
                        )}
                        {(lead.status === 'failed' || lead.status === 'pending') && (
                          <button
                            onClick={() => handleMarkStatus(lead.id, 'invalid')}
                            className="text-xs text-slate-500 hover:text-slate-700 border border-slate-200 px-2 py-1 rounded"
                          >
                            {t('markInvalid')}
                          </button>
                        )}
                        {lead.status !== 'duplicate' && lead.status !== 'sent' && (
                          <button
                            onClick={() => handleMarkStatus(lead.id, 'duplicate')}
                            className="text-xs text-slate-500 hover:text-slate-700 border border-slate-200 px-2 py-1 rounded"
                          >
                            {t('markDuplicateShort')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {total > 25 && (
          <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-sm text-slate-500">
            <span>{t('pageOf', { page, totalPages: Math.ceil(total / 25) })}</span>
            <div className="flex gap-2">
              {page > 1 && (
                <button onClick={() => setFilter('page', String(page - 1))}
                  className="border border-slate-200 px-3 py-1 rounded hover:bg-slate-50">
                  {t('previous')}
                </button>
              )}
              {page < Math.ceil(total / 25) && (
                <button onClick={() => setFilter('page', String(page + 1))}
                  className="border border-slate-200 px-3 py-1 rounded hover:bg-slate-50">
                  {t('next')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LeadsPage() {
  const { t } = useI18n();
  return (
    <Suspense fallback={<div className="p-8 text-slate-400">{t('loading')}</div>}>
      <LeadsContent />
    </Suspense>
  );
}
