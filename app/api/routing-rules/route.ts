import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

export async function GET() {
  const rules = await prisma.routingRule.findMany({
    include: { branch: true },
    orderBy: { priority: 'desc' },
  });
  return NextResponse.json({ success: true, data: rules });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { name, priority = 0, field, operator, value, branchId, isActive = true } = body;
  if (!name || !field || !operator || !value || !branchId)
    return NextResponse.json({ success: false, error: 'name, field, operator, value, and branchId are required.' }, { status: 400 });
  const rule = await prisma.routingRule.create({
    data: { name, priority: Number(priority), field, operator, value, branchId, isActive },
    include: { branch: true },
  });
  return NextResponse.json({ success: true, data: rule }, { status: 201 });
}
