import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

const SOURCES = new Set(['', 'facebook', 'website', 'manual', 'landing_page', 'rav_messer', 'other', 'unknown']);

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

async function findManagedCampaign(
  source: string,
  campaignId: string,
  campaignName: string
) {
  return prisma.campaign.findFirst({
    where: {
      source,
      ...(campaignId
        ? {
            campaignId: { equals: campaignId, mode: 'insensitive' },
            ...(campaignName ? { name: { equals: campaignName, mode: 'insensitive' } } : {}),
          }
        : { name: { equals: campaignName, mode: 'insensitive' } }),
    },
  });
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

  const managedCampaignId = body.managedCampaignId === undefined ? '' : text(body.managedCampaignId);
  const managedCampaign = managedCampaignId
    ? await prisma.campaign.findUnique({ where: { id: managedCampaignId } })
    : null;
  if (managedCampaignId && !managedCampaign) {
    return NextResponse.json({ success: false, error: 'הקמפיין המנוהל שנבחר אינו קיים.' }, { status: 400 });
  }

  const source = managedCampaign?.source ?? (body.source === undefined ? existing.source : text(body.source).toLowerCase());
  const campaignId = managedCampaign?.campaignId ?? (body.campaignId === undefined ? existing.campaignId : text(body.campaignId));
  const campaignName = managedCampaign?.name ?? (body.campaignName === undefined ? existing.campaignName : text(body.campaignName));
  const courseId = body.courseId === undefined ? existing.courseId : text(body.courseId);
  const active = body.isActive === undefined ? existing.isActive : body.isActive;
  const existingLinkedCampaign = await findManagedCampaign(
    existing.source,
    existing.campaignId,
    existing.campaignName
  );
  const linkedCampaign = managedCampaign ?? existingLinkedCampaign;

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
    const data = await prisma.$transaction(async tx => {
      if (existingLinkedCampaign && managedCampaign && existingLinkedCampaign.id !== managedCampaign.id) {
        await tx.campaign.updateMany({
          where: { id: existingLinkedCampaign.id, courseId: existing.courseId },
          data: { courseId: null },
        });
      }
      if (linkedCampaign) {
        await tx.campaign.update({
          where: { id: linkedCampaign.id },
          data: { courseId: active ? courseId : null },
        });
      }
      return tx.campaignCourseMapping.update({
        where: { id },
        data: { source, campaignId, campaignName, courseId, isActive: active },
        include: { course: { select: { id: true, name: true, isActive: true } } },
      });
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
  const existing = await prisma.campaignCourseMapping.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ success: false, error: 'המיפוי לא נמצא.' }, { status: 404 });

  const linkedCampaign = await findManagedCampaign(existing.source, existing.campaignId, existing.campaignName);
  await prisma.$transaction(async tx => {
    if (linkedCampaign) {
      await tx.campaign.updateMany({
        where: { id: linkedCampaign.id, courseId: existing.courseId },
        data: { courseId: null },
      });
    }
    await tx.campaignCourseMapping.delete({ where: { id } });
  });
  return NextResponse.json({ success: true });
}
