import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

function courseName(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && (error as { code?: unknown }).code === 'P2002';
}

export async function GET() {
  const data = await prisma.course.findMany({
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    include: {
      _count: { select: { leads: true, campaignMappings: true } },
    },
  });
  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: 'נתוני הבקשה אינם תקינים.' }, { status: 400 });
  }

  const name = courseName(body.name);
  if (name.length < 2 || name.length > 120) {
    return NextResponse.json(
      { success: false, error: 'שם הקורס חייב להכיל 2–120 תווים.' },
      { status: 400 }
    );
  }

  const duplicate = await prisma.course.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json({ success: false, error: 'קורס בשם זה כבר קיים.' }, { status: 409 });
  }

  try {
    const data = await prisma.course.create({
      data: { name, isActive: body.isActive !== false },
      include: { _count: { select: { leads: true, campaignMappings: true } } },
    });
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ success: false, error: 'קורס בשם זה כבר קיים.' }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: 'שמירת הקורס נכשלה.' }, { status: 500 });
  }
}
