import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { getCampaignLeadWhere } from '@/lib/modules/campaign-service';
import {
  createLeadsCsv,
  createLeadsXlsx,
  type LeadExportRecord,
} from '@/lib/modules/lead-export';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PURCHASE_STATUSES = new Set(['in_progress', 'purchased', 'not_relevant']);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
  const status = searchParams.get('status')?.trim() || undefined;
  const source = searchParams.get('source')?.trim() || undefined;
  const courseId = searchParams.get('courseId')?.trim() || undefined;
  const arboxAccountId = searchParams.get('arboxAccountId')?.trim() || undefined;
  const managedCampaignId = searchParams.get('managedCampaignId')?.trim() || undefined;
  const requestedPurchaseStatus = searchParams.get('purchaseStatus')?.trim() || '';
  const purchaseStatus = PURCHASE_STATUSES.has(requestedPurchaseStatus) ? requestedPurchaseStatus : undefined;
  const query = searchParams.get('q')?.trim().slice(0, 120) || undefined;
  const sort = searchParams.get('sort') === 'oldest' ? 'oldest' : 'newest';
  const managedCampaignWhere = managedCampaignId
    ? await getCampaignLeadWhere(managedCampaignId)
    : undefined;

  const where: Prisma.LeadWhereInput = {
    ...(status ? { status } : {}),
    ...(source ? { source } : {}),
    ...(courseId ? { courseId } : {}),
    ...(arboxAccountId ? { resolvedArboxAccountId: arboxAccountId } : {}),
    ...(managedCampaignId
      ? (managedCampaignWhere ?? { id: '__missing_managed_campaign__' })
      : {}),
    ...(purchaseStatus ? { purchaseStatus } : {}),
    ...(query ? {
      OR: [
        { fullName: { contains: query, mode: 'insensitive' } },
        { phone: { contains: query } },
        { email: { contains: query, mode: 'insensitive' } },
      ],
    } : {}),
  };

  const leads = await prisma.lead.findMany({
    where,
    orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' },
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
      purchaseStatus: true,
      purchaseAmount: true,
      status: true,
      errorMessage: true,
      message: true,
      createdAt: true,
      updatedAt: true,
      notes: {
        orderBy: { createdAt: 'asc' },
        select: { content: true, createdAt: true },
      },
    },
  });

  const records: LeadExportRecord[] = leads.map(lead => ({
    ...lead,
    purchaseAmount: lead.purchaseAmount?.toString() ?? null,
    internalNotes: lead.notes
      .map(note => `${note.createdAt.toISOString()} — ${note.content}`)
      .join('\n'),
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
