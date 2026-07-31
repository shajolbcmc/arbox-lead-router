import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await prisma.branch.findUnique({
      where: { id },
      include: { _count: { select: { routingRules: true } } },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'הסניף לא נמצא.' }, { status: 404 });
    }

    const nextAccountId = body.arboxAccountId !== undefined ? text(body.arboxAccountId) : existing.arboxAccountId;
    if (!nextAccountId) {
      return NextResponse.json({ success: false, error: 'נדרש חשבון Arbox.' }, { status: 400 });
    }
    if (nextAccountId !== existing.arboxAccountId && existing._count.routingRules > 0) {
      return NextResponse.json(
        { success: false, error: 'לא ניתן להעביר סניף לחשבון אחר כל עוד קיימים עבורו כללי ניתוב.' },
        { status: 400 }
      );
    }

    const account = await prisma.arboxAccount.findUnique({ where: { id: nextAccountId } });
    if (!account || (nextAccountId !== existing.arboxAccountId && !account.isActive)) {
      return NextResponse.json({ success: false, error: 'חשבון Arbox שנבחר אינו פעיל או לא נמצא.' }, { status: 400 });
    }

    const nextBranchId = body.arboxBranchId !== undefined ? text(body.arboxBranchId) : existing.arboxBranchId;
    const duplicate = await prisma.branch.findFirst({
      where: { arboxAccountId: nextAccountId, arboxBranchId: nextBranchId, id: { not: id } },
    });
    if (duplicate) {
      return NextResponse.json({ success: false, error: 'מזהה המיקום כבר קיים בחשבון Arbox שנבחר.' }, { status: 400 });
    }

    const updated = await prisma.branch.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: text(body.name) } : {}),
        ...(body.arboxBranchId !== undefined ? { arboxBranchId: nextBranchId } : {}),
        ...(body.arboxAccountId !== undefined ? { arboxAccountId: nextAccountId } : {}),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
      },
      include: { arboxAccount: { select: { id: true, name: true, isActive: true } } },
    });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    const message = error instanceof Error && error.message.includes('Unique constraint')
      ? 'מזהה המיקום כבר קיים בחשבון Arbox שנבחר.'
      : 'עדכון הסניף נכשל.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.branch.delete({ where: { id } });
    return NextResponse.json({ success: true, message: 'הסניף נמחק.' });
  } catch {
    return NextResponse.json(
      { success: false, error: 'לא ניתן למחוק סניף שמקושר לכללי ניתוב. ניתן להשבית אותו.' },
      { status: 400 }
    );
  }
}
