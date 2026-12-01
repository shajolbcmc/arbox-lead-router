import { prisma } from '@/lib/prisma/client';
import type { CourseResolution, LeadData, ManualDestinationSelection, RoutingResult } from '@/lib/types';
import { validateLead } from './lead-validator';
import { checkDuplicate } from './duplicate-checker';
import { resolveManualRoute, resolveRoute } from './routing-engine';
import { sendLeadToArbox } from './arbox-client';
import { logLeadToSheets } from './sheets-logger';
import { safeLogger } from './safe-logger';
import { resolveCourseForLead } from './course-service';
import { sendLeadEmailNotification } from './smtp-notification-service';

export interface ProcessResult {
  success: boolean;
  leadId: string;
  status: string;
  message: string;
}

async function addEvent(leadId: string, step: string, status: string, message: string, metadata?: object) {
  await prisma.leadEventLog.create({
    data: { leadId, step, status, message, metadata: JSON.stringify(metadata ?? {}) },
  });
}

function resolvedName(selectedId: string, selectedName: string, actualId: string): string {
  if (!actualId) return '';
  return selectedId === actualId && selectedName ? selectedName : 'ברירת המחדל של החשבון';
}

async function recordLeadEmailNotification(
  leadId: string,
  lead: LeadData,
  route: RoutingResult,
  arboxLeadId: string,
  resolvedAssigneeId?: string
) {
  try {
    const result = await sendLeadEmailNotification({
      leadId,
      fullName: lead.fullName,
      phone: lead.phone,
      email: lead.email,
      source: lead.source,
      campaignId: lead.campaignId,
      campaignName: lead.campaignName,
      formName: lead.formName,
      courseName: lead.courseName || '',
      arboxAccountName: route.arboxAccountName,
      branchName: route.branchName,
      assigneeName: resolvedName(
        route.assigneeId,
        route.assigneeName,
        resolvedAssigneeId || route.assigneeId
      ),
      arboxLeadId,
    });

    if (!result.skipped) {
      await addEvent(
        leadId,
        'email-notification',
        result.success ? 'success' : 'warn',
        result.message,
        { recipientCount: result.recipientCount ?? 0 }
      );
    }
  } catch (error) {
    safeLogger.warn('email-notification', 'Email notification handling failed', {
      leadId,
      message: error instanceof Error ? error.message : 'unknown',
    });
    try {
      await addEvent(
        leadId,
        'email-notification',
        'warn',
        'שליחת התראת האימייל נכשלה.'
      );
    } catch (eventError) {
      safeLogger.warn('email-notification', 'Email notification event logging failed', {
        leadId,
        message: eventError instanceof Error ? eventError.message : 'unknown',
      });
    }
  }
}

export async function processLead(
  lead: LeadData,
  manualDestination?: ManualDestinationSelection,
  facebook?: { leadId: string; dashboardOnly?: boolean }
): Promise<ProcessResult> {
  const validation = validateLead(lead);
  const dup = validation.valid ? await checkDuplicate(lead) : { isDuplicate: false };
  let course: CourseResolution = { courseId: null, courseName: '' };
  try {
    course = await resolveCourseForLead(lead);
  } catch (error) {
    safeLogger.warn('lead-processor', 'Course resolution failed', {
      message: error instanceof Error ? error.message : 'unknown',
      courseId: lead.courseId,
    });
  }

  const initialStatus = !validation.valid ? 'invalid' : dup.isDuplicate ? 'duplicate' : 'pending';
  const initialError = !validation.valid
    ? validation.errors.join('; ')
    : dup.isDuplicate ? `כפילות של ליד ${dup.existingLeadId}` : '';

  const saved = await prisma.lead.create({
    data: {
      fullName: lead.fullName,
      firstName: lead.firstName,
      lastName: lead.lastName,
      phone: lead.phone,
      email: lead.email,
      source: lead.source,
      campaignId: lead.campaignId,
      campaignName: lead.campaignName,
      formId: lead.formId,
      formName: lead.formName,
      city: lead.city,
      selectedBranch: lead.selectedBranch,
      courseId: course.courseId,
      courseName: course.courseName,
      resolvedArboxAccountId: null,
      resolvedArboxAccountName: '',
      resolvedBranchId: '',
      resolvedBranchName: '',
      resolvedAssigneeId: '',
      resolvedAssigneeName: '',
      resolvedSourceId: '',
      resolvedSourceName: '',
      resolvedStatusId: '',
      resolvedStatusName: '',
      routingRuleName: '',
      resolvedCampaign: '',
      resolvedComment: '',
      message: lead.message,
      status: initialStatus,
      errorMessage: initialError,
      rawPayload: JSON.stringify(lead.rawPayload),
      facebookLeadId: facebook?.leadId,
      createdAt: facebook ? new Date(lead.createdAt) : undefined,
      arboxResponse: '',
    },
  });
  const leadId = saved.id;
  safeLogger.info('lead-processor', `Lead saved: ${leadId} [${initialStatus}]`);

  if (course.courseId) {
    await addEvent(
      leadId,
      'course',
      'resolved',
      `הקורס שנבחר: ${course.courseName}`,
      { courseId: course.courseId, courseName: course.courseName, mappingId: course.mappingId }
    );
  }

  if (!validation.valid) {
    await addEvent(leadId, 'validate', 'invalid', validation.errors.join('; '));
    return { success: false, leadId, status: 'invalid', message: validation.errors.join('; ') };
  }
  await addEvent(leadId, 'validate', 'passed', 'אימות הנתונים עבר בהצלחה');

  if (dup.isDuplicate) {
    await addEvent(leadId, 'duplicate-check', 'duplicate', `כפילות של ליד ${dup.existingLeadId}`);
    return { success: false, leadId, status: 'duplicate', message: `כפילות של ליד ${dup.existingLeadId}` };
  }
  await addEvent(leadId, 'duplicate-check', 'passed', 'לא נמצאה כפילות');

  if (facebook?.dashboardOnly) {
    await addEvent(leadId, 'facebook-import', 'pending', 'הליד נשמר בלוח הבקרה.');
    return { success: true, leadId, status: 'pending', message: 'הליד נשמר בלוח הבקרה.' };
  }

  let route: RoutingResult;
  try {
    route = manualDestination
      ? await resolveManualRoute(manualDestination)
      : await resolveRoute(lead);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'לא ניתן לקבוע יעד Arbox לליד.';
    await prisma.lead.update({
      where: { id: leadId },
      data: { status: 'failed', errorMessage: message },
    });
    await addEvent(leadId, 'routing', 'failed', message, {
      manualDestination: Boolean(manualDestination),
      arboxAccountId: manualDestination?.arboxAccountId,
      branchId: manualDestination?.branchId,
      assigneeId: manualDestination?.assigneeId,
    });
    return { success: false, leadId, status: 'failed', message };
  }

  await prisma.lead.update({
    where: { id: leadId },
    data: {
      resolvedArboxAccountId: route.arboxAccountId || null,
      resolvedArboxAccountName: route.arboxAccountName,
      resolvedBranchId: route.branchId,
      resolvedBranchName: route.branchName,
      resolvedAssigneeId: route.assigneeId,
      resolvedAssigneeName: route.assigneeName,
      resolvedSourceId: route.sourceId,
      resolvedSourceName: route.sourceName,
      resolvedStatusId: route.statusId,
      resolvedStatusName: route.statusName,
      routingRuleName: route.ruleName || '',
      resolvedCampaign: route.campaignOverride || lead.campaignName,
      resolvedComment: route.commentOverride,
    },
  });
  await addEvent(
    leadId,
    'routing',
    'resolved',
    `חשבון Arbox: ${route.arboxAccountName}; סניף: ${route.branchName} (${route.branchId})${route.assigneeName ? `; איש צוות: ${route.assigneeName} (${route.assigneeId})` : ''}`,
    {
      ruleName: route.ruleName,
      arboxAccountId: route.arboxAccountId,
      arboxAccountName: route.arboxAccountName,
      branchId: route.branchId,
      branchName: route.branchName,
      assigneeId: route.assigneeId,
      assigneeName: route.assigneeName,
      sourceId: route.sourceId,
      sourceName: route.sourceName,
      statusId: route.statusId,
      statusName: route.statusName,
    }
  );

  const routedLead: LeadData = {
    ...lead,
    resolvedArboxAccountId: route.arboxAccountId,
    resolvedArboxAccountName: route.arboxAccountName,
    resolvedBranchId: route.branchId,
    resolvedBranchName: route.branchName,
    resolvedAssigneeId: route.assigneeId,
    resolvedAssigneeName: route.assigneeName,
    resolvedSourceId: route.sourceId,
    resolvedSourceName: route.sourceName,
    resolvedStatusId: route.statusId,
    resolvedStatusName: route.statusName,
    routingRuleName: route.ruleName,
    resolvedCampaign: route.campaignOverride || lead.campaignName,
    resolvedComment: route.commentOverride,
  };

  const arboxResult = await sendLeadToArbox(routedLead, route);
  const newStatus = arboxResult.success ? 'sent' : 'failed';
  const resolved = arboxResult.resolvedDestination;

  await prisma.lead.update({
    where: { id: leadId },
    data: {
      status: newStatus,
      arboxResponse: JSON.stringify(arboxResult.rawResponse ?? {}),
      errorMessage: arboxResult.error ?? '',
      ...(resolved ? {
        resolvedArboxAccountId: resolved.arboxAccountId,
        resolvedArboxAccountName: resolved.arboxAccountName,
        resolvedAssigneeId: resolved.assigneeId,
        resolvedAssigneeName: resolvedName(route.assigneeId, route.assigneeName, resolved.assigneeId),
        resolvedSourceId: resolved.sourceId,
        resolvedSourceName: resolvedName(route.sourceId, route.sourceName, resolved.sourceId),
        resolvedStatusId: resolved.statusId,
        resolvedStatusName: resolvedName(route.statusId, route.statusName, resolved.statusId),
        resolvedCampaign: resolved.campaign,
        resolvedComment: resolved.comment,
      } : {}),
    },
  });
  await addEvent(
    leadId,
    'arbox-send',
    newStatus,
    arboxResult.success ? `נשלח. מזהה Arbox: ${arboxResult.leadId ?? 'לא ידוע'}` : `שגיאה: ${arboxResult.error}`,
    {
      arboxLeadId: arboxResult.leadId,
      destination: arboxResult.resolvedDestination,
    }
  );

  if (arboxResult.success) {
    await recordLeadEmailNotification(
      leadId,
      { ...routedLead, courseName: course.courseName },
      route,
      arboxResult.leadId ?? '',
      resolved?.assigneeId
    );
  }

  const sheetsResult = await logLeadToSheets({
    timestamp: new Date().toISOString(),
    fullName: lead.fullName,
    phone: lead.phone,
    email: lead.email,
    source: lead.source,
    campaignName: lead.campaignName,
    formName: lead.formName,
    resolvedBranchId: route.branchId,
    resolvedBranchName: route.branchName,
    arboxStatus: newStatus,
    arboxLeadId: arboxResult.leadId ?? '',
    errorNotes: arboxResult.error ?? '',
  });
  if (!sheetsResult.skipped) {
    await addEvent(leadId, 'sheets-log', sheetsResult.success ? 'success' : 'warn', sheetsResult.message);
  }

  return {
    success: arboxResult.success,
    leadId,
    status: newStatus,
    message: arboxResult.success ? 'הליד נשלח לארבוקס.' : `השליחה נכשלה: ${arboxResult.error}`,
  };
}

export async function retryLead(leadId: string): Promise<ProcessResult> {
  const existing = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!existing) return { success: false, leadId, status: 'not_found', message: 'הליד לא נמצא.' };
  if (existing.status === 'sent') return { success: false, leadId, status: 'sent', message: 'הליד כבר נשלח.' };

  const lead: LeadData = {
    fullName: existing.fullName,
    firstName: existing.firstName,
    lastName: existing.lastName,
    phone: existing.phone,
    email: existing.email,
    source: existing.source as LeadData['source'],
    campaignId: existing.campaignId,
    campaignName: existing.campaignName,
    formId: existing.formId,
    formName: existing.formName,
    city: existing.city,
    selectedBranch: existing.selectedBranch,
    courseId: existing.courseId || undefined,
    courseName: existing.courseName,
    resolvedArboxAccountId: existing.resolvedArboxAccountId || undefined,
    resolvedArboxAccountName: existing.resolvedArboxAccountName,
    resolvedBranchId: existing.resolvedBranchId,
    resolvedBranchName: existing.resolvedBranchName,
    resolvedAssigneeId: existing.resolvedAssigneeId,
    resolvedAssigneeName: existing.resolvedAssigneeName,
    resolvedSourceId: existing.resolvedSourceId,
    resolvedSourceName: existing.resolvedSourceName,
    resolvedStatusId: existing.resolvedStatusId,
    resolvedStatusName: existing.resolvedStatusName,
    routingRuleName: existing.routingRuleName,
    resolvedCampaign: existing.resolvedCampaign,
    resolvedComment: existing.resolvedComment,
    message: existing.message,
    rawPayload: JSON.parse(existing.rawPayload || '{}'),
    status: 'pending',
    createdAt: existing.createdAt.toISOString(),
  };

  const route: RoutingResult = {
    matched: Boolean(existing.routingRuleName && existing.routingRuleName !== 'default'),
    arboxAccountId: existing.resolvedArboxAccountId || '',
    arboxAccountName: existing.resolvedArboxAccountName,
    branchId: existing.resolvedBranchId,
    branchName: existing.resolvedBranchName,
    assigneeId: existing.resolvedAssigneeId,
    assigneeName: existing.resolvedAssigneeName,
    sourceId: existing.resolvedSourceId,
    sourceName: existing.resolvedSourceName,
    statusId: existing.resolvedStatusId,
    statusName: existing.resolvedStatusName,
    campaignOverride: existing.resolvedCampaign,
    commentOverride: existing.resolvedComment,
    commentIsFinal: true,
    ruleName: existing.routingRuleName || 'retry-saved-destination',
  };

  const arboxResult = await sendLeadToArbox(lead, route);
  const newStatus = arboxResult.success ? 'sent' : 'failed';

  await prisma.lead.update({
    where: { id: leadId },
    data: {
      status: newStatus,
      arboxResponse: JSON.stringify(arboxResult.rawResponse ?? {}),
      errorMessage: arboxResult.error ?? '',
    },
  });
  await prisma.leadEventLog.create({
    data: {
      leadId,
      step: 'retry',
      status: newStatus,
      message: arboxResult.success ? 'השליחה החוזרת הצליחה.' : `השליחה החוזרת נכשלה: ${arboxResult.error}`,
      metadata: JSON.stringify({
        arboxLeadId: arboxResult.leadId,
        destination: arboxResult.resolvedDestination,
      }),
    },
  });

  if (arboxResult.success) {
    await recordLeadEmailNotification(
      leadId,
      lead,
      route,
      arboxResult.leadId ?? '',
      arboxResult.resolvedDestination?.assigneeId
    );
  }

  return {
    success: arboxResult.success,
    leadId,
    status: newStatus,
    message: arboxResult.success ? 'הליד נשלח מחדש.' : `השליחה החוזרת נכשלה: ${arboxResult.error}`,
  };
}
