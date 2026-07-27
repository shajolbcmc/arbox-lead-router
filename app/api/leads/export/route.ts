// app/api/leads/export/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

const CSV_COLUMNS = [
  'id',
  'fullName',
  'firstName',
  'lastName',
  'phone',
  'email',
  'source',
  'campaignId',
  'campaignName',
  'formId',
  'formName',
  'city',
  'selectedBranch',
  'resolvedBranchId',
  'resolvedBranchName',
  'resolvedAssigneeId',
  'resolvedAssigneeName',
  'resolvedSourceId',
  'resolvedSourceName',
  'resolvedStatusId',
  'resolvedStatusName',
  'routingRuleName',
  'resolvedCampaign',
  'status',
  'errorMessage',
  'message',
  'createdAt',
  'updatedAt',
] as const;

type CsvColumn = (typeof CSV_COLUMNS)[number];

function csvEscape(value: unknown): string {
  const text = value instanceof Date ? value.toISOString() : String(value ?? '');
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status') || undefined;
  const source = searchParams.get('source') || undefined;

  const where = {
    ...(status ? { status } : {}),
    ...(source ? { source } : {}),
  };

  const leads = await prisma.lead.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  const rows = [
    CSV_COLUMNS.join(','),
    ...leads.map(lead => CSV_COLUMNS.map((column: CsvColumn) => csvEscape(lead[column])).join(',')),
  ];

  const filename = `arbox-leads-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(`\uFEFF${rows.join('\n')}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
