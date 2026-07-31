import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function GET() {
  const branches = await prisma.branch.findMany({
    include: { arboxAccount: { select: { id: true, name: true, isActive: true } } },
    orderBy: [{ arboxAccount: { name: 'asc' } }, { name: 'asc' }],
  });
  return NextResponse.json({ success: true, data: branches });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = text(body.name);
    const arboxBranchId = text(body.arboxBranchId);
    const arboxAccountId = text(body.arboxAccountId);
    const isActive = body.isActive !== false;

    if (!name || !arboxBranchId || !arboxAccountId) {
      return NextResponse.json(
        { success: false, error: 'נדרשים חשבון Arbox, שם סניף ומזהה מיקום של Arbox.' },
        { status: 400 }
      );
    }

    const account = await prisma.arboxAccount.findFirst({ where: { id: arboxAccountId, isActive: true } });
    if (!account) {
      return NextResponse.json({ success: false, error: 'חשבון Arbox שנבחר אינו פעיל או לא נמצא.' }, { status: 400 });
    }
    const duplicate = await prisma.branch.findFirst({ where: { arboxAccountId, arboxBranchId } });
    if (duplicate) {
      return NextResponse.json({ success: false, error: 'מזהה המיקום כבר קיים בחשבון Arbox שנבחר.' }, { status: 400 });
    }

    const branch = await prisma.branch.create({
      data: { name, arboxBranchId, arboxAccountId, isActive },
      include: { arboxAccount: { select: { id: true, name: true, isActive: true } } },
    });
    return NextResponse.json({ success: true, data: branch }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error && error.message.includes('Unique constraint')
      ? 'מזהה המיקום כבר קיים בחשבון Arbox שנבחר.'
      : 'שמירת הסניף נכשלה.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
