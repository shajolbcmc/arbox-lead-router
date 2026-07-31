import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import type { Prisma } from '@prisma/client';

function courseName(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && (error as { code?: unknown }).code === 'P2002';
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: 'נתוני הבקשה אינם תקינים.' }, { status: 400 });
  }

  const existing = await prisma.course.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ success: false, error: 'הקורס לא נמצא.' }, { status: 404 });

  const data: { name?: string; isActive?: boolean } = {};
  if (body.name !== undefined) {
    const name = courseName(body.name);
    if (name.length < 2 || name.length > 120) {
      return NextResponse.json(
        { success: false, error: 'שם הקורס חייב להכיל 2–120 תווים.' },
        { status: 400 }
      );
    }
    const duplicate = await prisma.course.findFirst({
      where: { id: { not: id }, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (duplicate) {
      return NextResponse.json({ success: false, error: 'קורס בשם זה כבר קיים.' }, { status: 409 });
    }
    data.name = name;
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') {
      return NextResponse.json({ success: false, error: 'מצב הקורס אינו תקין.' }, { status: 400 });
    }
    data.isActive = body.isActive;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, error: 'לא נשלחו שדות לעדכון.' }, { status: 400 });
  }

  try {
    await prisma.$transaction(async (transaction: Prisma.TransactionClient) => {
      const course = await transaction.course.update({ where: { id }, data });
      if (data.name && data.name !== existing.name) {
        await transaction.lead.updateMany({ where: { courseId: id }, data: { courseName: data.name } });
      }
      if (data.isActive === false) {
        await transaction.campaignCourseMapping.updateMany({
          where: { courseId: id, isActive: true },
          data: { isActive: false },
        });
      }
      return course;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ success: false, error: 'קורס בשם זה כבר קיים.' }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: 'עדכון הקורס נכשל.' }, { status: 500 });
  }

  const result = await prisma.course.findUnique({
    where: { id },
    include: { _count: { select: { leads: true, campaignMappings: true } } },
  });
  return NextResponse.json({ success: true, data: result });
}
