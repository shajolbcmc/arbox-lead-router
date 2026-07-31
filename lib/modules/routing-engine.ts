import { prisma } from '@/lib/prisma/client';
import type { LeadData, ManualDestinationSelection, RoutingResult } from '@/lib/types';
import { safeLogger } from './safe-logger';
import { fetchArboxDestinationLookups } from './arbox-client';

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

function emptyDestination(
  arboxAccountId: string,
  arboxAccountName: string,
  branchId: string,
  branchName: string,
  ruleName?: string
): RoutingResult {
  return {
    matched: false,
    arboxAccountId,
    arboxAccountName,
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
    where: {
      isActive: true,
      branch: { isActive: true },
      arboxAccount: { isActive: true },
    },
    include: { branch: true, arboxAccount: true },
    orderBy: { priority: 'desc' },
  });

  for (const rule of rules) {
    const leadValue = getFieldValue(lead, rule.field);
    if (matchesCondition(leadValue, rule.operator, rule.value)) {
      safeLogger.info('routing-engine', `Rule matched: "${rule.name}"`, {
        arboxAccountId: rule.arboxAccountId,
        branchId: rule.branch.arboxBranchId,
        assigneeId: rule.assigneeId,
        sourceId: rule.sourceId,
        statusId: rule.statusId,
      });
      return {
        matched: true,
        arboxAccountId: rule.arboxAccountId,
        arboxAccountName: rule.arboxAccount.name,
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

  const defaultAccount = await prisma.arboxAccount.findFirst({
    where: { isActive: true },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });

  if (defaultAccount) {
    const defaultBranch = await prisma.branch.findFirst({
      where: { isActive: true, arboxAccountId: defaultAccount.id },
      orderBy: { createdAt: 'asc' },
    });

    if (defaultBranch) {
      safeLogger.warn('routing-engine', 'No rule matched. Using first active branch from the default Arbox account.', {
        arboxAccountId: defaultAccount.id,
        branchId: defaultBranch.arboxBranchId,
      });
      return emptyDestination(
        defaultAccount.id,
        defaultAccount.name,
        defaultBranch.arboxBranchId,
        defaultBranch.name,
        'default'
      );
    }
  }

  safeLogger.error('routing-engine', 'No routing rule and no active Arbox destination found.');
  return emptyDestination('', 'לא ידוע', '', 'לא ידוע');
}

function selectedLookupItem(
  sections: Awaited<ReturnType<typeof fetchArboxDestinationLookups>>['sections'],
  key: string,
  id: string
) {
  return sections.find(section => section.key === key)?.items.find(item => item.id === id);
}

function isActiveLookupItem(item: { active?: string; raw: unknown }): boolean {
  const rawActive = item.raw && typeof item.raw === 'object'
    ? String((item.raw as Record<string, unknown>).active ?? '')
    : '';
  const active = String(item.active ?? rawActive).toLowerCase();
  return !['0', 'false', 'inactive'].includes(active);
}

export async function resolveManualRoute(selection: ManualDestinationSelection): Promise<RoutingResult> {
  const arboxAccountId = selection.arboxAccountId.trim();
  const branchId = selection.branchId.trim();
  const assigneeId = selection.assigneeId.trim();
  const sourceId = selection.sourceId.trim();
  const statusId = selection.statusId.trim();

  if (!arboxAccountId || !branchId || !assigneeId) {
    throw new Error('יש לבחור חשבון Arbox, סניף ואיש צוות.');
  }

  const branch = await prisma.branch.findFirst({
    where: {
      id: branchId,
      isActive: true,
      arboxAccountId,
      arboxAccount: { isActive: true },
    },
    include: { arboxAccount: true },
  });
  if (!branch) {
    throw new Error('הסניף שנבחר אינו פעיל או אינו שייך לחשבון Arbox שנבחר.');
  }

  const lookupResult = await fetchArboxDestinationLookups(arboxAccountId);
  if (!lookupResult.success) {
    throw new Error(lookupResult.message || 'לא ניתן לאמת את אפשרויות היעד של Arbox.');
  }

  const location = selectedLookupItem(lookupResult.sections, 'locations', branch.arboxBranchId);
  if (!location) {
    throw new Error('מזהה המיקום של הסניף לא הוחזר מחשבון Arbox שנבחר.');
  }

  const assignee = lookupResult.sections
    .find(section => section.key === 'users')
    ?.items.find(item => {
      if (item.id !== assigneeId) return false;
      const locationId = item.locationId
        || (item.raw && typeof item.raw === 'object'
          ? String((item.raw as Record<string, unknown>).location_id ?? '')
          : '');
      return locationId === branch.arboxBranchId;
    });
  if (!assignee || !isActiveLookupItem(assignee)) {
    throw new Error('איש הצוות שנבחר אינו פעיל או אינו שייך לסניף שנבחר.');
  }

  const source = sourceId ? selectedLookupItem(lookupResult.sections, 'sources', sourceId) : undefined;
  if (sourceId && !source) {
    throw new Error('מקור הליד שנבחר אינו קיים בחשבון Arbox שנבחר.');
  }

  const status = statusId ? selectedLookupItem(lookupResult.sections, 'statuses', statusId) : undefined;
  if (statusId && !status) {
    throw new Error('סטטוס הליד שנבחר אינו קיים בחשבון Arbox שנבחר.');
  }

  safeLogger.info('routing-engine', 'Manual destination selected.', {
    arboxAccountId,
    branchId: branch.arboxBranchId,
    assigneeId,
    sourceId,
    statusId,
  });

  return {
    matched: true,
    arboxAccountId,
    arboxAccountName: branch.arboxAccount.name,
    branchId: branch.arboxBranchId,
    branchName: branch.name,
    assigneeId,
    assigneeName: assignee.name,
    sourceId,
    sourceName: source?.name || '',
    statusId,
    statusName: status?.name || '',
    campaignOverride: '',
    commentOverride: '',
    ruleName: 'בחירה ידנית',
  };
}

