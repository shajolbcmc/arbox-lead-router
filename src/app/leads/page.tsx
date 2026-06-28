import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { formatDate, truncate } from '@/lib/format';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { RetryLeadButton } from '@/components/leads/RetryLeadButton';

export const dynamic = 'force-dynamic';

export default async function LeadsPage({ searchParams }: { searchParams: { status?: string; source?: string; branch?: string } }) {
  const where = {
    status: searchParams.status || undefined,
    source: searchParams.source || undefined,
    resolvedBranchId: searchParams.branch || undefined
  };

  const [leads, branches] = await Promise.all([
    prisma.lead.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.branch.findMany({ orderBy: { name: 'asc' } })
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Leads</h1>
          <p className="mt-1 text-sm text-slate-500">Filter, inspect, and retry lead submissions.</p>
        </div>
        <Link href="/leads/new" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">New Lead</Link>
      </div>

      <form className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
        <select name="status" defaultValue={searchParams.status || ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All statuses</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="duplicate">Duplicate</option>
          <option value="invalid">Invalid</option>
          <option value="pending">Pending</option>
        </select>
        <select name="source" defaultValue={searchParams.source || ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All sources</option>
          <option value="facebook">Facebook</option>
          <option value="website">Website</option>
          <option value="manual">Manual</option>
          <option value="landing_page">Landing Page</option>
          <option value="other">Other</option>
        </select>
        <select name="branch" defaultValue={searchParams.branch || ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All branches</option>
          {branches.map((branch) => <option key={branch.id} value={branch.arboxBranchId || branch.id}>{branch.name}</option>)}
        </select>
        <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Apply Filters</button>
      </form>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr><th className="px-5 py-3">Lead</th><th>Contact</th><th>Source</th><th>Branch</th><th>Status</th><th>Created</th><th></th></tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id} className="border-t border-slate-100 align-top">
                  <td className="px-5 py-3"><Link href={`/leads/${lead.id}`} className="font-medium hover:underline">{truncate(lead.fullName || 'Unnamed', 40)}</Link><div className="text-xs text-slate-500">{truncate(lead.campaignName, 40)}</div></td>
                  <td>{lead.phone || lead.email || '-'}</td>
                  <td>{lead.source}</td>
                  <td>{lead.resolvedBranchName || '-'}</td>
                  <td><StatusBadge status={lead.status} /></td>
                  <td>{formatDate(lead.createdAt)}</td>
                  <td className="px-5 py-3">{lead.status === 'failed' ? <RetryLeadButton leadId={lead.id} /> : null}</td>
                </tr>
              ))}
              {!leads.length ? <tr><td className="px-5 py-8 text-center text-slate-500" colSpan={7}>No leads found.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
