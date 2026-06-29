import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { name, priority, field, operator, value, branchId, isActive } = await request.json();
  const updated = await prisma.routingRule.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(priority !== undefined ? { priority: Number(priority) } : {}),
      ...(field !== undefined ? { field } : {}),
      ...(operator !== undefined ? { operator } : {}),
      ...(value !== undefined ? { value } : {}),
      ...(branchId !== undefined ? { branchId } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    },
    include: { branch: true },
  });
  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await prisma.routingRule.delete({ where: { id } });
  return NextResponse.json({ success: true, message: 'Rule deleted.' });
}
