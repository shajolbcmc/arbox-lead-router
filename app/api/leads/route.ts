import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { getCampaignLeadWhere } from '@/lib/modules/campaign-service';

const PURCHASE_STATUSES = new Set(['in_progress', 'purchased', 'not_relevant']);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const page = Math.max(parseInt(searchParams.get('page') ?? '1') || 1, 1);
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') ?? '25') || 25, 1), 100);
  const status = searchParams.get('status')?.trim() || undefined;
  const source = searchParams.get('source')?.trim() || undefined;
  const courseId = searchParams.get('courseId')?.trim() || undefined;
  const arboxAccountId = searchParams.get('arboxAccountId')?.trim() || undefined;
  const managedCampaignId = searchParams.get('managedCampaignId')?.trim() || undefined;
  const requestedPurchaseStatus = searchParams.get('purchaseStatus')?.trim() || '';
  const purchaseStatus = PURCHASE_STATUSES.has(requestedPurchaseStatus) ? requestedPurchaseStatus : undefined;
  const query = searchParams.get('q')?.trim().slice(0, 120) || undefined;
  const sort = searchParams.get('sort') === 'oldest' ? 'oldest' : 'newest';
  const skip = (page - 1) * limit;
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

  const [data, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' },
      skip,
      take: limit,
    }),
    prisma.lead.count({ where }),
  ]);

  return NextResponse.json({ success: true, data, total, page, limit });
}
