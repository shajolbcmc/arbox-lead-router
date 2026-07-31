// app/page.tsx
'use client';

import { useEffect, useState } from 'react';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/useI18n';

interface Stats {
  total: number;
  sent: number;
  failed: number;
  duplicate: number;
  invalid: number;
  pending: number;
  purchases: number;
  purchaseAmountTotal: number;
  purchaseRate: number;
  recent: Array<{
    id: string;
    fullName: string;
    phone: string;
    email: string;
    source: string;
    campaignName: string;
    resolvedBranchName: string;
    status: string;
    errorMessage: string;
    createdAt: string;
  }>;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const { t, formatSource, dateLocale } = useI18n();

  useEffect(() => {
    fetch('/api/stats')
      .then(r => r.json())
      .then(d => { setStats(d.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const refresh = () => {
    setLoading(true);
    fetch('/api/stats')
      .then(r => r.json())
      .then(d => { setStats(d.data); setLoading(false); });
  };

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('dashboard')}</h1>
          <p className="text-slate-500 text-sm mt-0.5">{t('leadRoutingOverview')}</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={refresh}
            className="text-sm text-slate-500 hover:text-slate-700 border border-slate-200 bg-white px-3 py-1.5 rounded-lg transition-colors"
          >
            {t('refresh')}
          </button>
          <Link
            href="/leads/new"
            className="text-sm bg-indigo-600 text-white px-4 py-1.5 rounded-lg hover:bg-indigo-700 transition-colors font-medium"
          >
            + {t('newLead')}
          </Link>
        </div>
      </div>

      {loading && (
        <div className="text-slate-400 text-sm py-12 text-center">{t('loadingStats')}</div>
      )}

      {!loading && stats && (
        <>
          {/* Purchase summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <StatCard label={t('purchaseCount')} value={stats.purchases} color="green" />
            <StatCard label={t('totalPurchaseAmount')} value={stats.purchaseAmountTotal} color="blue" />
            <StatCard label={t('purchaseConversionRate')} value={stats.purchaseRate} suffix="%" color="amber" />
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
            <StatCard label={t('totalLeads')} value={stats.total} color="default" />
            <StatCard label={t('sent')}      value={stats.sent}      color="green" />
            <StatCard label={t('failed')}    value={stats.failed}    color="red"   />
            <StatCard label={t('duplicate')} value={stats.duplicate} color="amber" />
            <StatCard label={t('invalid')}   value={stats.invalid}   color="slate" />
            <StatCard label={t('pending')}   value={stats.pending}   color="blue"  />
          </div>

          {/* Recent leads */}
          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">{t('recentLeads')}</h2>
              <Link href="/leads" className="text-sm text-indigo-600 hover:text-indigo-700">
                {t('viewAll')}
              </Link>
            </div>

            {stats.recent.length === 0 ? (
              <div className="px-6 py-12 text-center text-slate-400 text-sm">
                {t('noLeadsYet')} <Link href="/leads/new" className="text-indigo-600 hover:underline">{t('submitFirstLead')}</Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100">
                      {[t('name'), t('phone'), t('source'), t('campaign'), t('branch'), t('status'), t('date'), ''].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {stats.recent.map(lead => (
                      <tr key={lead.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 font-medium text-slate-900">{lead.fullName}</td>
                        <td className="px-4 py-3 text-slate-600">{lead.phone}</td>
                        <td className="px-4 py-3">
                          <span className="inline-block bg-slate-100 text-slate-600 rounded text-xs px-2 py-0.5">
                            {formatSource(lead.source)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500 max-w-[120px] truncate">{lead.campaignName || '—'}</td>
                        <td className="px-4 py-3 text-slate-500">{lead.resolvedBranchName || '—'}</td>
                        <td className="px-4 py-3"><StatusBadge status={lead.status} /></td>
                        <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                          {new Date(lead.createdAt).toLocaleDateString(dateLocale)}
                        </td>
                        <td className="px-4 py-3">
                          <Link href={`/leads/${lead.id}`} className="text-indigo-600 hover:text-indigo-700 text-xs">
                            {t('view')}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Quick links */}
          {(stats.failed > 0 || stats.invalid > 0) && (
            <div className="mt-4 flex gap-3">
              {stats.failed > 0 && (
                <Link
                  href="/leads?status=failed"
                  className="text-sm text-red-600 border border-red-200 bg-red-50 px-3 py-1.5 rounded-lg hover:bg-red-100 transition-colors"
                >
                  ⚠ {t('failedLeadsNeedAttention', { count: stats.failed, plural: stats.failed !== 1 ? 's' : '' })}
                </Link>
              )}
              {stats.invalid > 0 && (
                <Link
                  href="/leads?status=invalid"
                  className="text-sm text-slate-600 border border-slate-200 bg-slate-50 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  {t('invalidLeads', { count: stats.invalid, plural: stats.invalid !== 1 ? 's' : '' })}
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
