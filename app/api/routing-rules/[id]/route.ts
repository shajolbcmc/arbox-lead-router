import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const existing = await prisma.routingRule.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ success: false, error: 'כלל הניתוב לא נמצא.' }, { status: 404 });
  }

  const arboxAccountId = body.arboxAccountId !== undefined ? text(body.arboxAccountId) : existing.arboxAccountId;
  const branchId = body.branchId !== undefined ? text(body.branchId) : existing.branchId;
  const validDestination = await prisma.branch.findFirst({
    where: { id: branchId, arboxAccountId },
    include: { arboxAccount: true },
  });
  const nextIsActive = body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;
  if (!validDestination || (nextIsActive && (!validDestination.isActive || !validDestination.arboxAccount.isActive))) {
    return NextResponse.json(
      { success: false, error: 'הסניף אינו שייך לחשבון Arbox שנבחר או שהיעד אינו פעיל.' },
      { status: 400 }
    );
  }

  const updated = await prisma.routingRule.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: text(body.name) } : {}),
      ...(body.priority !== undefined ? { priority: Number(body.priority) } : {}),
      ...(body.field !== undefined ? { field: text(body.field) } : {}),
      ...(body.operator !== undefined ? { operator: text(body.operator) } : {}),
      ...(body.value !== undefined ? { value: text(body.value) } : {}),
      ...(body.branchId !== undefined ? { branchId } : {}),
      ...(body.arboxAccountId !== undefined ? { arboxAccountId } : {}),
      ...(body.assigneeId !== undefined ? { assigneeId: text(body.assigneeId) } : {}),
      ...(body.assigneeName !== undefined ? { assigneeName: text(body.assigneeName) } : {}),
      ...(body.sourceId !== undefined ? { sourceId: text(body.sourceId) } : {}),
      ...(body.sourceName !== undefined ? { sourceName: text(body.sourceName) } : {}),
      ...(body.statusId !== undefined ? { statusId: text(body.statusId) } : {}),
      ...(body.statusName !== undefined ? { statusName: text(body.statusName) } : {}),
      ...(body.campaignOverride !== undefined ? { campaignOverride: text(body.campaignOverride) } : {}),
      ...(body.commentOverride !== undefined ? { commentOverride: text(body.commentOverride) } : {}),
      ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
    },
    include: { branch: true, arboxAccount: { select: { id: true, name: true, isActive: true } } },
  });
  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await prisma.routingRule.delete({ where: { id } });
  return NextResponse.json({ success: true, message: 'כלל הניתוב נמחק.' });
}
