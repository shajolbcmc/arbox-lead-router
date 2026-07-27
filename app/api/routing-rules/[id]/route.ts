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
  const updated = await prisma.routingRule.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: text(body.name) } : {}),
      ...(body.priority !== undefined ? { priority: Number(body.priority) } : {}),
      ...(body.field !== undefined ? { field: text(body.field) } : {}),
      ...(body.operator !== undefined ? { operator: text(body.operator) } : {}),
      ...(body.value !== undefined ? { value: text(body.value) } : {}),
      ...(body.branchId !== undefined ? { branchId: text(body.branchId) } : {}),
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
