import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import {
  createLeadsCsv,
  createLeadsXlsx,
  type LeadExportRecord,
} from '@/lib/modules/lead-export';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
  const status = searchParams.get('status') || undefined;
  const source = searchParams.get('source') || undefined;
  const courseId = searchParams.get('courseId') || undefined;

  const leads = await prisma.lead.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(source ? { source } : {}),
      ...(courseId ? { courseId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      source: true,
      campaignId: true,
      campaignName: true,
      formId: true,
      formName: true,
      city: true,
      selectedBranch: true,
      courseId: true,
      courseName: true,
      resolvedArboxAccountId: true,
      resolvedArboxAccountName: true,
      resolvedBranchId: true,
      resolvedBranchName: true,
      resolvedAssigneeId: true,
      resolvedAssigneeName: true,
      resolvedSourceId: true,
      resolvedSourceName: true,
      resolvedStatusId: true,
      resolvedStatusName: true,
      routingRuleName: true,
      resolvedCampaign: true,
      resolvedComment: true,
      purchased: true,
      purchaseAmount: true,
      status: true,
      errorMessage: true,
      message: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const records: LeadExportRecord[] = leads.map(lead => ({
    ...lead,
    purchaseAmount: lead.purchaseAmount?.toString() ?? null,
  }));

  const date = new Date().toISOString().slice(0, 10);
  const content = format === 'xlsx' ? createLeadsXlsx(records) : createLeadsCsv(records);
  const filename = `arbox-leads-${date}.${format}`;
  const contentType = format === 'xlsx'
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'text/csv; charset=utf-8';

  return new NextResponse(new Uint8Array(content), {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
