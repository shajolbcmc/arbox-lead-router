import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

async function validateDestination(arboxAccountId: string, branchId: string) {
  const branch = await prisma.branch.findFirst({
    where: {
      id: branchId,
      arboxAccountId,
      isActive: true,
      arboxAccount: { isActive: true },
    },
  });
  return Boolean(branch);
}

export async function GET() {
  const rules = await prisma.routingRule.findMany({
    include: {
      branch: true,
      arboxAccount: { select: { id: true, name: true, isActive: true } },
    },
    orderBy: { priority: 'desc' },
  });
  return NextResponse.json({ success: true, data: rules });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const name = text(body.name);
  const field = text(body.field);
  const operator = text(body.operator);
  const value = text(body.value);
  const branchId = text(body.branchId);
  const arboxAccountId = text(body.arboxAccountId);

  if (!name || !field || !operator || !value || !branchId || !arboxAccountId) {
    return NextResponse.json(
      { success: false, error: 'נדרשים שם, שדה, אופרטור, ערך, חשבון Arbox וסניף יעד.' },
      { status: 400 }
    );
  }

  if (!await validateDestination(arboxAccountId, branchId)) {
    return NextResponse.json(
      { success: false, error: 'הסניף אינו שייך לחשבון Arbox שנבחר או שאחד מהם אינו פעיל.' },
      { status: 400 }
    );
  }

  const rule = await prisma.routingRule.create({
    data: {
      name,
      priority: Number(body.priority || 0),
      field,
      operator,
      value,
      branchId,
      arboxAccountId,
      assigneeId: text(body.assigneeId),
      assigneeName: text(body.assigneeName),
      sourceId: text(body.sourceId),
      sourceName: text(body.sourceName),
      statusId: text(body.statusId),
      statusName: text(body.statusName),
      campaignOverride: text(body.campaignOverride),
      commentOverride: text(body.commentOverride),
      isActive: body.isActive !== false,
    },
    include: { branch: true, arboxAccount: { select: { id: true, name: true, isActive: true } } },
  });

  return NextResponse.json({ success: true, data: rule }, { status: 201 });
}
