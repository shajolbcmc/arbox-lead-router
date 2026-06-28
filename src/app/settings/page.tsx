import { prisma } from '@/lib/prisma';
import { getSettingsForClient } from '@/modules/settings-service';
import { SettingsClient } from '@/components/settings/SettingsClient';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const [settings, branches, rules] = await Promise.all([
    getSettingsForClient(),
    prisma.branch.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.routingRule.findMany({ orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }] })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Store API settings, branches, and routing rules inside the app. Secrets are masked in the UI.</p>
      </div>
      <SettingsClient
        initialSettings={settings}
        initialBranches={branches.map((branch) => ({ id: branch.id, name: branch.name, arboxBranchId: branch.arboxBranchId, isActive: branch.isActive }))}
        initialRules={rules.map((rule) => ({ id: rule.id, name: rule.name, priority: rule.priority, field: rule.field, operator: rule.operator, value: rule.value, branchId: rule.branchId, isActive: rule.isActive }))}
      />
    </div>
  );
}
