import { prisma } from '@/lib/prisma/client';
import type { LeadData, RoutingResult } from '@/lib/types';
import { safeLogger } from './safe-logger';

function getFieldValue(lead: LeadData, field: string): string {
  switch (field) {
    case 'source': return lead.source;
    case 'campaign_name': return lead.campaignName;
    case 'form_name': return lead.formName;
    case 'city': return lead.city;
    case 'selected_branch': return lead.selectedBranch;
    default: return '';
  }
}

function matchesCondition(leadValue: string, operator: string, ruleValue: string): boolean {
  const lv = leadValue.toLowerCase().trim();
  const rv = ruleValue.toLowerCase().trim();
  switch (operator) {
    case 'equals': return lv === rv;
    case 'contains': return lv.includes(rv);
    case 'starts_with': return lv.startsWith(rv);
    case 'regex': {
      try { return new RegExp(ruleValue, 'i').test(leadValue); }
      catch { return false; }
    }
    default: return false;
  }
}

function emptyDestination(branchId: string, branchName: string, ruleName?: string): RoutingResult {
  return {
    matched: false,
    branchId,
    branchName,
    assigneeId: '',
    assigneeName: '',
    sourceId: '',
    sourceName: '',
    statusId: '',
    statusName: '',
    campaignOverride: '',
    commentOverride: '',
    ruleName,
  };
}

export async function resolveRoute(lead: LeadData): Promise<RoutingResult> {
  const rules = await prisma.routingRule.findMany({
    where: { isActive: true },
    include: { branch: true },
    orderBy: { priority: 'desc' },
  });

  for (const rule of rules) {
    const leadValue = getFieldValue(lead, rule.field);
    if (matchesCondition(leadValue, rule.operator, rule.value)) {
      safeLogger.info('routing-engine', `Rule matched: "${rule.name}"`, {
        branchId: rule.branch.arboxBranchId,
        assigneeId: rule.assigneeId,
        sourceId: rule.sourceId,
        statusId: rule.statusId,
      });
      return {
        matched: true,
        branchId: rule.branch.arboxBranchId,
        branchName: rule.branch.name,
        assigneeId: rule.assigneeId,
        assigneeName: rule.assigneeName,
        sourceId: rule.sourceId,
        sourceName: rule.sourceName,
        statusId: rule.statusId,
        statusName: rule.statusName,
        campaignOverride: rule.campaignOverride,
        commentOverride: rule.commentOverride,
        ruleName: rule.name,
      };
    }
  }

  const defaultBranch = await prisma.branch.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });

  if (defaultBranch) {
    safeLogger.warn('routing-engine', 'No rule matched. Using first active branch as default.');
    return emptyDestination(defaultBranch.arboxBranchId, defaultBranch.name, 'default');
  }

  safeLogger.error('routing-engine', 'No routing rule and no default branch found.');
  return emptyDestination('', 'Unknown');
}
