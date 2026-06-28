import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { formatDate, truncate } from '@/lib/format';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [total, sent, failed, duplicate, invalid, recent] = await Promise.all([
    prisma.lead.count(),
    prisma.lead.count({ where: { status: 'sent' } }),
    prisma.lead.count({ where: { status: 'failed' } }),
    prisma.lead.count({ where: { status: 'duplicate' } }),
    prisma.lead.count({ where: { status: 'invalid' } }),
    prisma.lead.findMany({ orderBy: { createdAt: 'desc' }, take: 10 })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">Overview of lead routing and Arbox submission status.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Leads" value={total} />
        <StatCard label="Sent" value={sent} />
        <StatCard label="Failed" value={failed} />
        <StatCard label="Duplicate" value={duplicate} />
        <StatCard label="Invalid" value={invalid} />
      </div>
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900">Recent Leads</h2>
          <Link href="/leads" className="text-sm font-medium text-slate-700 hover:underline">View all</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr><th className="px-5 py-3">Lead</th><th>Source</th><th>Branch</th><th>Status</th><th>Created</th></tr>
            </thead>
            <tbody>
              {recent.map((lead) => (
                <tr key={lead.id} className="border-t border-slate-100">
                  <td className="px-5 py-3"><Link className="font-medium hover:underline" href={`/leads/${lead.id}`}>{truncate(lead.fullName || lead.email || lead.phone || 'Unnamed')}</Link></td>
                  <td>{lead.source}</td>
                  <td>{lead.resolvedBranchName || '-'}</td>
                  <td><StatusBadge status={lead.status} /></td>
                  <td>{formatDate(lead.createdAt)}</td>
                </tr>
              ))}
              {!recent.length ? <tr><td className="px-5 py-8 text-center text-slate-500" colSpan={5}>No leads yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
