import { prisma } from '@/lib/prisma';
import { findDuplicateLead } from '@/modules/duplicate-checker';
import { validateLead } from '@/modules/lead-validator';
import { resolveRoute } from '@/modules/routing-engine';
import { sendLeadToArbox } from '@/modules/arbox-client';
import { logLeadEvent, safeJson } from '@/modules/safe-logger';
import { logLeadToGoogleSheets } from '@/modules/sheets-logger';
import type { LeadData, LeadStatus } from '@/types/lead';


function parseRawPayload(value?: string | null) {
  if (!value) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function serialize(value: unknown) {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return JSON.stringify({ error: 'Could not serialize payload.' });
  }
}

export async function createLeadRecord(lead: LeadData, status: LeadStatus = 'pending') {
  return prisma.lead.create({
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
      message: lead.message,
      status,
      rawPayload: serialize(lead.rawPayload)
    }
  });
}

export async function processLead(lead: LeadData) {
  const record = await createLeadRecord(lead);
  await logLeadEvent({ leadId: record.id, step: 'received', status: 'success', message: 'Lead received.', metadata: lead });

  const validation = validateLead(lead);
  if (!validation.valid) {
    const updated = await prisma.lead.update({
      where: { id: record.id },
      data: { status: 'invalid', errorMessage: validation.errors.join(' ') }
    });
    await logLeadEvent({
      leadId: record.id,
      step: 'validation',
      status: 'failed',
      message: validation.errors.join(' ')
    });
    return updated;
  }

  await logLeadEvent({ leadId: record.id, step: 'validation', status: 'success', message: 'Lead is valid.' });

  const duplicate = await findDuplicateLead(lead, record.id);
  if (duplicate) {
    const updated = await prisma.lead.update({
      where: { id: record.id },
      data: {
        status: 'duplicate',
        errorMessage: `Duplicate lead found: ${duplicate.id}`
      }
    });
    await logLeadEvent({
      leadId: record.id,
      step: 'duplicate_check',
      status: 'failed',
      message: `Duplicate lead found: ${duplicate.id}`
    });
    return updated;
  }

  await logLeadEvent({ leadId: record.id, step: 'duplicate_check', status: 'success', message: 'No duplicate found.' });

  const route = await resolveRoute(lead);
  if (!route) {
    const updated = await prisma.lead.update({
      where: { id: record.id },
      data: {
        status: 'failed',
        errorMessage: 'No routing rule or active branch matched this lead.'
      }
    });
    await logLeadEvent({
      leadId: record.id,
      step: 'routing',
      status: 'failed',
      message: 'No routing rule or active branch matched this lead.'
    });
    return updated;
  }

  await prisma.lead.update({
    where: { id: record.id },
    data: {
      resolvedBranchId: route.arboxBranchId ?? route.branchId,
      resolvedBranchName: route.branchName
    }
  });
  await logLeadEvent({ leadId: record.id, step: 'routing', status: 'success', message: `Routed to ${route.branchName}.`, metadata: route });

  const arboxResult = await sendLeadToArbox({ lead, arboxBranchId: route.arboxBranchId ?? route.branchId });
  const finalStatus: LeadStatus = arboxResult.success ? 'sent' : 'failed';

  const updated = await prisma.lead.update({
    where: { id: record.id },
    data: {
      status: finalStatus,
      errorMessage: arboxResult.errorMessage ?? null,
      arboxResponse: safeJson(arboxResult.responseBody ?? arboxResult)
    }
  });

  await logLeadEvent({
    leadId: record.id,
    step: 'arbox_send',
    status: arboxResult.success ? 'success' : 'failed',
    message: arboxResult.errorMessage ?? 'Lead sent to Arbox.',
    metadata: arboxResult
  });

  const sheetsResult = await logLeadToGoogleSheets({
    leadId: record.id,
    lead,
    status: finalStatus,
    branchName: route.branchName,
    message: arboxResult.errorMessage
  });

  await logLeadEvent({
    leadId: record.id,
    step: 'google_sheets',
    status: sheetsResult.skipped ? 'skipped' : 'success',
    message: sheetsResult.message
  });

  return updated;
}

export async function retryLead(leadId: string) {
  const existing = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!existing) throw new Error('Lead not found.');

  const lead: LeadData = {
    fullName: existing.fullName ?? undefined,
    firstName: existing.firstName ?? undefined,
    lastName: existing.lastName ?? undefined,
    phone: existing.phone ?? undefined,
    email: existing.email ?? undefined,
    source: existing.source as LeadData['source'],
    campaignId: existing.campaignId ?? undefined,
    campaignName: existing.campaignName ?? undefined,
    formId: existing.formId ?? undefined,
    formName: existing.formName ?? undefined,
    city: existing.city ?? undefined,
    selectedBranch: existing.selectedBranch ?? undefined,
    message: existing.message ?? undefined,
    rawPayload: parseRawPayload(existing.rawPayload)
  };

  await prisma.lead.update({
    where: { id: leadId },
    data: { status: 'pending', errorMessage: null }
  });
  await logLeadEvent({ leadId, step: 'retry', status: 'success', message: 'Retry started.' });

  const route = await resolveRoute(lead);
  if (!route) {
    const updated = await prisma.lead.update({
      where: { id: leadId },
      data: { status: 'failed', errorMessage: 'No routing rule or active branch matched this lead.' }
    });
    await logLeadEvent({ leadId, step: 'routing', status: 'failed', message: 'No routing rule or active branch matched this lead.' });
    return updated;
  }

  const arboxResult = await sendLeadToArbox({ lead, arboxBranchId: route.arboxBranchId ?? route.branchId });
  const finalStatus: LeadStatus = arboxResult.success ? 'sent' : 'failed';

  const updated = await prisma.lead.update({
    where: { id: leadId },
    data: {
      status: finalStatus,
      errorMessage: arboxResult.errorMessage ?? null,
      resolvedBranchId: route.arboxBranchId ?? route.branchId,
      resolvedBranchName: route.branchName,
      arboxResponse: safeJson(arboxResult.responseBody ?? arboxResult)
    }
  });

  await logLeadEvent({
    leadId,
    step: 'arbox_send',
    status: arboxResult.success ? 'success' : 'failed',
    message: arboxResult.errorMessage ?? 'Lead sent to Arbox on retry.',
    metadata: arboxResult
  });

  return updated;
}
