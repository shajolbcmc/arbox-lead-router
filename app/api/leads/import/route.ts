// app/api/leads/import/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { normalizeManualPayload } from '@/lib/modules/lead-normalizer';
import { validateLead } from '@/lib/modules/lead-validator';
import { checkDuplicate } from '@/lib/modules/duplicate-checker';
import { resolveRoute } from '@/lib/modules/routing-engine';
import { processLead } from '@/lib/modules/lead-processor';

type CsvRow = Record<string, string>;

const MAX_IMPORT_ROWS = 500;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
      continue;
    }

    current += char;
  }

  result.push(current.trim());
  return result;
}

function parseCsv(text: string): CsvRow[] {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n').filter(line => line.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map(header => header.trim());
  return lines.slice(1).map(line => {
    const values = parseCsvLine(line);
    const row: CsvRow = {};
    headers.forEach((header, index) => {
      row[header] = values[index] ?? '';
    });
    return row;
  });
}

function readRowValue(row: CsvRow, keys: string[]): string {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== '') return row[key];
  }
  return '';
}

function mapCsvRowToManualPayload(row: CsvRow): Record<string, string> {
  return {
    fullName: readRowValue(row, ['fullName', 'full_name', 'name']),
    firstName: readRowValue(row, ['firstName', 'first_name']),
    lastName: readRowValue(row, ['lastName', 'last_name']),
    phone: readRowValue(row, ['phone', 'mobile', 'phone_number']),
    email: readRowValue(row, ['email', 'email_address']),
    source: readRowValue(row, ['source']) || 'manual',
    campaignName: readRowValue(row, ['campaignName', 'campaign_name', 'campaign']),
    formName: readRowValue(row, ['formName', 'form_name']),
    city: readRowValue(row, ['city']),
    selectedBranch: readRowValue(row, ['selectedBranch', 'selected_branch', 'branch']),
    message: readRowValue(row, ['message', 'notes']),
  };
}

async function saveImportedLeadOnly(payload: Record<string, string>) {
  const lead = normalizeManualPayload(payload);
  const validation = validateLead(lead);
  const dup = validation.valid ? await checkDuplicate(lead) : { isDuplicate: false };
  const route = validation.valid && !dup.isDuplicate
    ? await resolveRoute(lead)
    : {
        matched: false,
        branchId: '',
        branchName: '',
        assigneeId: '',
        assigneeName: '',
        sourceId: '',
        sourceName: '',
        statusId: '',
        statusName: '',
        campaignOverride: '',
        commentOverride: '',
        ruleName: '',
      };

  const status = !validation.valid ? 'invalid' : dup.isDuplicate ? 'duplicate' : 'pending';
  const errorMessage = !validation.valid
    ? validation.errors.join('; ')
    : dup.isDuplicate ? `Duplicate of lead ${dup.existingLeadId}` : '';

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
      message: lead.message,
      status,
      errorMessage,
      rawPayload: JSON.stringify(lead.rawPayload),
      arboxResponse: '',
    },
  });

  await prisma.leadEventLog.create({
    data: {
      leadId: saved.id,
      step: 'csv-import',
      status,
      message: status === 'pending'
        ? 'Imported to dashboard only. Not sent to Arbox.'
        : errorMessage,
      metadata: JSON.stringify({ importedOnly: true, ruleName: route.ruleName }),
    },
  });

  return { success: status === 'pending', leadId: saved.id, status, message: errorMessage || 'Imported.' };
}

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid form data.' }, { status: 400 });
  }

  const file = formData.get('file');
  const sendToArbox = formData.get('sendToArbox') === 'true';

  if (!(file instanceof File)) {
    return NextResponse.json({ success: false, error: 'CSV file is required.' }, { status: 400 });
  }

  const rows = parseCsv(await file.text());
  if (rows.length === 0) {
    return NextResponse.json({ success: false, error: 'CSV has no importable rows.' }, { status: 400 });
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    return NextResponse.json({ success: false, error: `Import limit is ${MAX_IMPORT_ROWS} rows per file.` }, { status: 400 });
  }

  const results = [];
  for (const row of rows) {
    const payload = mapCsvRowToManualPayload(row);
    const result = sendToArbox
      ? await processLead(normalizeManualPayload(payload))
      : await saveImportedLeadOnly(payload);
    results.push(result);
  }

  const summary = results.reduce(
    (acc, result) => {
      acc.total += 1;
      acc[result.status] = (acc[result.status] ?? 0) + 1;
      return acc;
    },
    { total: 0 } as Record<string, number>
  );

  return NextResponse.json({
    success: true,
    data: { summary, results },
    message: `Imported ${summary.total} lead${summary.total === 1 ? '' : 's'}.`,
  });
}
