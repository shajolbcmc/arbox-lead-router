import { prisma } from '@/lib/prisma/client';
import type { LeadData } from '@/lib/types';
import { validateLead } from './lead-validator';
import { checkDuplicate } from './duplicate-checker';
import { resolveRoute } from './routing-engine';
import { sendLeadToArbox } from './arbox-client';
import { logLeadToSheets } from './sheets-logger';
import { safeLogger } from './safe-logger';

export interface ProcessResult {
  success: boolean; leadId: string; status: string; message: string;
}

async function addEvent(leadId: string, step: string, status: string, message: string, metadata?: object) {
  await prisma.leadEventLog.create({
    data: { leadId, step, status, message, metadata: JSON.stringify(metadata ?? {}) },
  });
}

export async function processLead(lead: LeadData): Promise<ProcessResult> {
  // Validate and deduplicate BEFORE saving to DB
  const validation = validateLead(lead);
  const dup = validation.valid ? await checkDuplicate(lead) : { isDuplicate: false };

  const initialStatus = !validation.valid ? 'invalid' : dup.isDuplicate ? 'duplicate' : 'pending';
  const initialError  = !validation.valid
    ? validation.errors.join('; ')
    : dup.isDuplicate ? `Duplicate of lead ${dup.existingLeadId}` : '';

  const saved = await prisma.lead.create({
    data: {
      fullName: lead.fullName, firstName: lead.firstName, lastName: lead.lastName,
      phone: lead.phone, email: lead.email, source: lead.source,
      campaignId: lead.campaignId, campaignName: lead.campaignName,
      formId: lead.formId, formName: lead.formName, city: lead.city,
      selectedBranch: lead.selectedBranch, resolvedBranchId: '', resolvedBranchName: '',
      message: lead.message, status: initialStatus, errorMessage: initialError,
      rawPayload: JSON.stringify(lead.rawPayload), arboxResponse: '',
    },
  });
  const leadId = saved.id;
  safeLogger.info('lead-processor', `Lead saved: ${leadId} [${initialStatus}]`);

  if (!validation.valid) {
    await addEvent(leadId, 'validate', 'invalid', validation.errors.join('; '));
    return { success: false, leadId, status: 'invalid', message: validation.errors.join('; ') };
  }
  await addEvent(leadId, 'validate', 'passed', 'Validation passed');

  if (dup.isDuplicate) {
    await addEvent(leadId, 'duplicate-check', 'duplicate', `Duplicate of lead ${dup.existingLeadId}`);
    return { success: false, leadId, status: 'duplicate', message: `Duplicate of lead ${dup.existingLeadId}` };
  }
  await addEvent(leadId, 'duplicate-check', 'passed', 'No duplicate found');

  // Route
  const route = await resolveRoute(lead);
  await prisma.lead.update({ where: { id: leadId }, data: { resolvedBranchId: route.branchId, resolvedBranchName: route.branchName } });
  await addEvent(leadId, 'routing', 'resolved', `Branch: ${route.branchName} (${route.branchId})`, { ruleName: route.ruleName });

  // Send to Arbox
  const arboxResult = await sendLeadToArbox({ ...lead, resolvedBranchId: route.branchId, resolvedBranchName: route.branchName }, route.branchId);
  const newStatus = arboxResult.success ? 'sent' : 'failed';

  await prisma.lead.update({
    where: { id: leadId },
    data: { status: newStatus, arboxResponse: JSON.stringify(arboxResult.rawResponse ?? {}), errorMessage: arboxResult.error ?? '' },
  });
  await addEvent(leadId, 'arbox-send', newStatus,
    arboxResult.success ? `Sent. Arbox ID: ${arboxResult.leadId ?? 'unknown'}` : `Error: ${arboxResult.error}`,
    { arboxLeadId: arboxResult.leadId }
  );

  // Google Sheets — non-blocking, never fails the lead
  const sheetsResult = await logLeadToSheets({
    timestamp: new Date().toISOString(), fullName: lead.fullName, phone: lead.phone,
    email: lead.email, source: lead.source, campaignName: lead.campaignName,
    formName: lead.formName, resolvedBranchId: route.branchId, resolvedBranchName: route.branchName,
    arboxStatus: newStatus, arboxLeadId: arboxResult.leadId ?? '', errorNotes: arboxResult.error ?? '',
  });
  if (!sheetsResult.skipped) {
    await addEvent(leadId, 'sheets-log', sheetsResult.success ? 'success' : 'warn', sheetsResult.message);
  }

  return {
    success: arboxResult.success, leadId, status: newStatus,
    message: arboxResult.success ? 'Lead sent to Arbox.' : `Failed: ${arboxResult.error}`,
  };
}

export async function retryLead(leadId: string): Promise<ProcessResult> {
  const existing = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!existing) return { success: false, leadId, status: 'not_found', message: 'Lead not found.' };
  if (existing.status === 'sent') return { success: false, leadId, status: 'sent', message: 'Already sent.' };

  const lead: LeadData = {
    fullName: existing.fullName, firstName: existing.firstName, lastName: existing.lastName,
    phone: existing.phone, email: existing.email, source: existing.source as LeadData['source'],
    campaignId: existing.campaignId, campaignName: existing.campaignName,
    formId: existing.formId, formName: existing.formName, city: existing.city,
    selectedBranch: existing.selectedBranch, resolvedBranchId: existing.resolvedBranchId,
    resolvedBranchName: existing.resolvedBranchName, message: existing.message,
    rawPayload: JSON.parse(existing.rawPayload || '{}'),
    status: 'pending', createdAt: existing.createdAt.toISOString(),
  };

  const arboxResult = await sendLeadToArbox(lead, existing.resolvedBranchId);
  const newStatus = arboxResult.success ? 'sent' : 'failed';

  await prisma.lead.update({
    where: { id: leadId },
    data: { status: newStatus, arboxResponse: JSON.stringify(arboxResult.rawResponse ?? {}), errorMessage: arboxResult.error ?? '' },
  });
  await prisma.leadEventLog.create({
    data: {
      leadId, step: 'retry', status: newStatus,
      message: arboxResult.success ? 'Retry successful.' : `Retry failed: ${arboxResult.error}`,
      metadata: JSON.stringify({ arboxLeadId: arboxResult.leadId }),
    },
  });

  return {
    success: arboxResult.success, leadId, status: newStatus,
    message: arboxResult.success ? 'Lead resent.' : `Retry failed: ${arboxResult.error}`,
  };
}
