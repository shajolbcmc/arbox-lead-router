import { prisma } from '@/lib/prisma';
import type { LeadData, ResolvedRoute, RoutingField } from '@/types/lead';

function fieldValue(lead: LeadData, field: string) {
  const map: Record<RoutingField, string | undefined> = {
    source: lead.source,
    campaign_name: lead.campaignName,
    form_name: lead.formName,
    city: lead.city,
    selected_branch: lead.selectedBranch
  };
  return (map[field as RoutingField] ?? '').toLowerCase();
}

function matches(value: string, operator: string, expected: string) {
  const actual = value.toLowerCase();
  const target = expected.toLowerCase();

  if (operator === 'equals') return actual === target;
  if (operator === 'contains') return actual.includes(target);
  if (operator === 'starts_with') return actual.startsWith(target);
  if (operator === 'regex') {
    try {
      return new RegExp(expected, 'i').test(value);
    } catch {
      return false;
    }
  }

  return false;
}

export async function resolveRoute(lead: LeadData): Promise<ResolvedRoute | null> {
  const rules = await prisma.routingRule.findMany({
    where: { isActive: true },
    include: { branch: true },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }]
  });

  for (const rule of rules) {
    if (!rule.branch || !rule.branch.isActive) continue;
    const value = fieldValue(lead, rule.field);
    if (matches(value, rule.operator, rule.value)) {
      return {
        branchId: rule.branch.id,
        branchName: rule.branch.name,
        arboxBranchId: rule.branch.arboxBranchId,
        ruleId: rule.id,
        ruleName: rule.name
      };
    }
  }

  if (lead.selectedBranch) {
    const selected = lead.selectedBranch.toLowerCase();
    const branch = await prisma.branch.findFirst({
      where: {
        isActive: true,
        OR: [
          { name: { equals: lead.selectedBranch } },
          { arboxBranchId: { equals: lead.selectedBranch } }
        ]
      }
    });

    if (branch) {
      return {
        branchId: branch.id,
        branchName: branch.name,
        arboxBranchId: branch.arboxBranchId
      };
    }

    const activeBranches = await prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' }
    });
    const containsBranch = activeBranches.find((branch) => branch.name.toLowerCase().includes(selected));

    if (containsBranch) {
      return {
        branchId: containsBranch.id,
        branchName: containsBranch.name,
        arboxBranchId: containsBranch.arboxBranchId
      };
    }
  }

  return null;
}
