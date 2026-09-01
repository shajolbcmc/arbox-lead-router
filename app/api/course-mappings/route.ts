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

async function duplicateMapping(
  source: string,
  campaignId: string,
  campaignName: string
) {
  return Boolean(await prisma.campaignCourseMapping.findFirst({
    where: {
      source,
      campaignId: { equals: campaignId, mode: 'insensitive' },
      campaignName: { equals: campaignName, mode: 'insensitive' },
    },
    select: { id: true },
  }));
}

export async function GET() {
  const data = await prisma.campaignCourseMapping.findMany({
    include: { course: { select: { id: true, name: true, isActive: true } } },
    orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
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

  const managedCampaignId = text(body.managedCampaignId);
  const managedCampaign = managedCampaignId
    ? await prisma.campaign.findUnique({ where: { id: managedCampaignId } })
    : null;
  if (managedCampaignId && !managedCampaign) {
    return NextResponse.json({ success: false, error: 'הקמפיין המנוהל שנבחר אינו קיים.' }, { status: 400 });
  }

  const source = managedCampaign?.source ?? text(body.source).toLowerCase();
  const campaignId = managedCampaign?.campaignId ?? text(body.campaignId);
  const campaignName = managedCampaign?.name ?? text(body.campaignName);
  const courseId = text(body.courseId);

  if (!SOURCES.has(source)) {
    return NextResponse.json({ success: false, error: 'מקור הקמפיין אינו תקין.' }, { status: 400 });
  }
  if (!campaignId && !campaignName) {
    return NextResponse.json({ success: false, error: 'יש להזין מזהה קמפיין או שם קמפיין.' }, { status: 400 });
  }
  if (campaignId.length > 200 || campaignName.length > 200) {
    return NextResponse.json({ success: false, error: 'פרטי הקמפיין ארוכים מדי.' }, { status: 400 });
  }

  const course = await prisma.course.findFirst({ where: { id: courseId, isActive: true } });
  if (!course) {
    return NextResponse.json({ success: false, error: 'יש לבחור קורס פעיל.' }, { status: 400 });
  }
  if (await duplicateMapping(source, campaignId, campaignName)) {
    return NextResponse.json({ success: false, error: 'מיפוי זה כבר קיים.' }, { status: 409 });
  }

  try {
    const data = await prisma.$transaction(async tx => {
      if (managedCampaign) {
        await tx.campaign.update({
          where: { id: managedCampaign.id },
          data: { courseId: body.isActive !== false ? courseId : null },
        });
      }
      return tx.campaignCourseMapping.create({
        data: { source, campaignId, campaignName, courseId, isActive: body.isActive !== false },
        include: { course: { select: { id: true, name: true, isActive: true } } },
      });
    });
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ success: false, error: 'מיפוי זה כבר קיים.' }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: 'שמירת שיוך הקמפיין נכשלה.' }, { status: 500 });
  }
}
