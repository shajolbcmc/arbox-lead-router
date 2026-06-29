import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

export async function GET() {
  const [total, sent, failed, duplicate, invalid, pending, recent] = await Promise.all([
    prisma.lead.count(),
    prisma.lead.count({ where: { status: 'sent' } }),
    prisma.lead.count({ where: { status: 'failed' } }),
    prisma.lead.count({ where: { status: 'duplicate' } }),
    prisma.lead.count({ where: { status: 'invalid' } }),
    prisma.lead.count({ where: { status: 'pending' } }),
    prisma.lead.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true, fullName: true, phone: true, email: true, source: true,
        campaignName: true, resolvedBranchName: true, status: true,
        errorMessage: true, createdAt: true,
      },
    }),
  ]);
  return NextResponse.json({ success: true, data: { total, sent, failed, duplicate, invalid, pending, recent } });
}
