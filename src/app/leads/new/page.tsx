import { prisma } from '@/lib/prisma';
import { NewLeadForm } from '@/components/leads/NewLeadForm';

export const dynamic = 'force-dynamic';

export default async function NewLeadPage() {
  const branches = await prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">New Manual Lead</h1>
        <p className="mt-1 text-sm text-slate-500">Manual leads use the same validation, duplicate check, routing, and Arbox send flow.</p>
      </div>
      <NewLeadForm branches={branches.map((branch) => ({ id: branch.id, name: branch.name, arboxBranchId: branch.arboxBranchId }))} />
    </div>
  );
}
