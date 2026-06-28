import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { formatDate } from '@/lib/format';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { RetryLeadButton } from '@/components/leads/RetryLeadButton';
import { LeadStatusActions } from '@/components/leads/LeadStatusActions';

export const dynamic = 'force-dynamic';

export default async function LeadDetailPage({ params }: { params: { id: string } }) {
  const lead = await prisma.lead.findUnique({
    where: { id: params.id },
    include: { events: { orderBy: { createdAt: 'asc' } } }
  });

  if (!lead) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{lead.fullName || lead.email || lead.phone || 'Lead Detail'}</h1>
          <p className="mt-1 text-sm text-slate-500">Created {formatDate(lead.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3"><StatusBadge status={lead.status} />{lead.status === 'failed' ? <RetryLeadButton leadId={lead.id} /> : null}<LeadStatusActions leadId={lead.id} /></div>
      </div>

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
        <Info label="Phone" value={lead.phone} />
        <Info label="Email" value={lead.email} />
        <Info label="Source" value={lead.source} />
        <Info label="Campaign" value={lead.campaignName} />
        <Info label="Form" value={lead.formName} />
        <Info label="City" value={lead.city} />
        <Info label="Selected Branch" value={lead.selectedBranch} />
        <Info label="Resolved Branch" value={lead.resolvedBranchName} />
        <Info label="Error" value={lead.errorMessage} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Event Log</h2>
        <div className="space-y-3">
          {lead.events.map((event) => (
            <div key={event.id} className="rounded-lg border border-slate-100 p-3">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={event.status} /><span className="font-medium">{event.step}</span><span className="text-xs text-slate-500">{formatDate(event.createdAt)}</span></div>
              {event.message ? <p className="mt-2 text-sm text-slate-600">{event.message}</p> : null}
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <CodeBlock title="Raw Payload" value={lead.rawPayload} />
        <CodeBlock title="Arbox Response" value={lead.arboxResponse} />
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value?: string | null }) {
  return <div><div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div><div className="mt-1 text-sm text-slate-800">{value || '-'}</div></div>;
}

function CodeBlock({ title, value }: { title: string; value?: string | null }) {
  let pretty = value || '-';
  try { pretty = JSON.stringify(JSON.parse(value || 'null'), null, 2); } catch {}
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">{pretty}</pre>
    </section>
  );
}
