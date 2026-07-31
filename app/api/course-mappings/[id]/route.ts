import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

const SOURCES = new Set(['', 'facebook', 'website', 'manual', 'landing_page', 'unknown']);

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && (error as { code?: unknown }).code === 'P2002';
}

async function isDuplicate(
  id: string,
  source: string,
  campaignId: string,
  campaignName: string
) {
  return Boolean(await prisma.campaignCourseMapping.findFirst({
    where: {
      id: { not: id },
      source,
      campaignId: { equals: campaignId, mode: 'insensitive' },
      campaignName: { equals: campaignName, mode: 'insensitive' },
    },
    select: { id: true },
  }));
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

  const existing = await prisma.campaignCourseMapping.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ success: false, error: 'המיפוי לא נמצא.' }, { status: 404 });

  const source = body.source === undefined ? existing.source : text(body.source).toLowerCase();
  const campaignId = body.campaignId === undefined ? existing.campaignId : text(body.campaignId);
  const campaignName = body.campaignName === undefined ? existing.campaignName : text(body.campaignName);
  const courseId = body.courseId === undefined ? existing.courseId : text(body.courseId);
  const active = body.isActive === undefined ? existing.isActive : body.isActive;

  if (!SOURCES.has(source)) return NextResponse.json({ success: false, error: 'מקור הקמפיין אינו תקין.' }, { status: 400 });
  if (!campaignId && !campaignName) {
    return NextResponse.json({ success: false, error: 'יש להזין מזהה קמפיין או שם קמפיין.' }, { status: 400 });
  }
  if (typeof active !== 'boolean') {
    return NextResponse.json({ success: false, error: 'מצב המיפוי אינו תקין.' }, { status: 400 });
  }
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) return NextResponse.json({ success: false, error: 'הקורס שנבחר אינו קיים.' }, { status: 400 });
  if (active && !course.isActive) {
    return NextResponse.json({ success: false, error: 'לא ניתן להפעיל מיפוי לקורס שאינו פעיל.' }, { status: 400 });
  }
  if (await isDuplicate(id, source, campaignId, campaignName)) {
    return NextResponse.json({ success: false, error: 'מיפוי זה כבר קיים.' }, { status: 409 });
  }

  try {
    const data = await prisma.campaignCourseMapping.update({
      where: { id },
      data: { source, campaignId, campaignName, courseId, isActive: active },
      include: { course: { select: { id: true, name: true, isActive: true } } },
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ success: false, error: 'מיפוי זה כבר קיים.' }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: 'עדכון שיוך הקמפיין נכשל.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const existing = await prisma.campaignCourseMapping.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return NextResponse.json({ success: false, error: 'המיפוי לא נמצא.' }, { status: 404 });
  await prisma.campaignCourseMapping.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
