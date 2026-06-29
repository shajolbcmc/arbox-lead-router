import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { events: { orderBy: { createdAt: 'asc' } } },
  });
  if (!lead) return NextResponse.json({ success: false, error: 'Lead not found' }, { status: 404 });
  return NextResponse.json({ success: true, data: lead });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const data: Record<string, string> = {};
  for (const key of ['status', 'errorMessage']) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  const updated = await prisma.lead.update({ where: { id }, data });
  return NextResponse.json({ success: true, data: updated });
}
