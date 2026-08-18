import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

export async function GET() {
  const [total, sent, failed, duplicate, invalid, pending, purchases, purchaseAmount, recent] = await Promise.all([
    prisma.lead.count(),
    prisma.lead.count({ where: { status: 'sent' } }),
    prisma.lead.count({ where: { status: 'failed' } }),
    prisma.lead.count({ where: { status: 'duplicate' } }),
    prisma.lead.count({ where: { status: 'invalid' } }),
    prisma.lead.count({ where: { status: 'pending' } }),
    prisma.lead.count({ where: { purchaseStatus: 'purchased' } }),
    prisma.lead.aggregate({
      where: { purchaseStatus: 'purchased' },
      _sum: { purchaseAmount: true },
    }),
    prisma.lead.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        source: true,
        campaignName: true,
        resolvedBranchName: true,
        status: true,
        errorMessage: true,
        createdAt: true,
      },
    }),
  ]);

  const purchaseAmountTotal = purchaseAmount._sum.purchaseAmount?.toNumber() ?? 0;
  const purchaseRate = total > 0 ? Number(((purchases / total) * 100).toFixed(1)) : 0;

  return NextResponse.json({
    success: true,
    data: {
      total,
      sent,
      failed,
      duplicate,
      invalid,
      pending,
      purchases,
      purchaseAmountTotal,
      purchaseRate,
      recent,
    },
  });
}
