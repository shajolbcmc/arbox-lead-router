import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const page   = parseInt(searchParams.get('page') ?? '1');
  const limit  = Math.min(parseInt(searchParams.get('limit') ?? '25'), 100);
  const status = searchParams.get('status') ?? undefined;
  const source = searchParams.get('source') ?? undefined;
  const courseId = searchParams.get('courseId') ?? undefined;
  const skip   = (page - 1) * limit;

  const where = {
    ...(status ? { status } : {}),
    ...(source ? { source } : {}),
    ...(courseId ? { courseId } : {}),
  };

  const [data, total] = await Promise.all([
    prisma.lead.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.lead.count({ where }),
  ]);

  return NextResponse.json({ success: true, data, total, page, limit });
}
