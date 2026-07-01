// app/leads/page.tsx
'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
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
  resolvedBranchId: string;
  resolvedBranchName: string;
  status: string;
  errorMessage: string;
  createdAt: string;
  updatedAt: string;
}

const STATUSES = ['', 'sent', 'failed', 'duplicate', 'invalid', 'pending'];
const SOURCES  = ['', 'facebook', 'website', 'manual', 'landing_page', 'unknown'];

function LeadsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const { t, formatStatus, formatSource, dateLocale } = useI18n();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<string | null>(null);

  const status = searchParams.get('status') ?? '';
  const source = searchParams.get('source') ?? '';
  const page   = parseInt(searchParams.get('page') ?? '1');

  const fetchLeads = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (source) params.set('source', source);
    params.set('page', String(page));
    params.set('limit', '25');

    fetch(`/api/leads?${params}`)
      .then(r => r.json())
      .then(d => {
        setLeads(d.data ?? []);
        setTotal(d.total ?? 0);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [status, source, page]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  const setFilter = (key: string, val: string) => {
    const p = new URLSearchParams(searchParams.toString());
    if (val) p.set(key, val); else p.delete(key);
    p.delete('page');
    router.push(`/leads?${p}`);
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
        addToast(data.message || t('retryFailed'), 'error');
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

  return (
    <div className="p-8">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('leads')}</h1>
          <p className="text-slate-500 text-sm mt-0.5">{total.toLocaleString()} {t('total')}</p>
        </div>
        <Link
          href="/leads/new"
          className="text-sm bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors font-medium"
        >
          + {t('newLead')}
        </Link>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-5 flex-wrap">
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
        {(status || source) && (
          <button
            onClick={() => router.push('/leads')}
            className="text-sm text-slate-500 hover:text-slate-700 border border-slate-200 bg-white px-3 py-1.5 rounded-lg"
          >
            {t('clearFilters')}
          </button>
        )}
      </div>

      {/* Table */}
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
                  {[t('name'), t('phone'), t('email'), t('source'), t('branch'), t('status'), t('error'), t('date'), t('actions')].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {leads.map(lead => (
                  <tr key={lead.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{lead.fullName}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{lead.phone}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-[160px] truncate">{lead.email}</td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-600 text-xs px-2 py-0.5 rounded">{formatSource(lead.source)}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{lead.resolvedBranchName || '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={lead.status} /></td>
                    <td className="px-4 py-3 text-red-500 text-xs max-w-[160px] truncate" title={lead.errorMessage}>
                      {lead.errorMessage || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap text-xs">
                      {new Date(lead.createdAt).toLocaleDateString(dateLocale)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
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

        {/* Pagination */}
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
