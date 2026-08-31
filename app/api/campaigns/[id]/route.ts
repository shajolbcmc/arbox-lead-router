import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import {
  CAMPAIGN_SOURCES,
  campaignLeadWhere,
  normalizeCampaignText,
} from '@/lib/modules/campaign-service';

const SOURCE_SET = new Set<string>(CAMPAIGN_SOURCES);

function nullableId(value: unknown): string | null {
  const normalized = normalizeCampaignText(value);
  return normalized || null;
}

async function duplicateCampaign(id: string, source: string, campaignId: string, name: string) {
  return prisma.campaign.findFirst({
    where: {
      id: { not: id },
      source,
      ...(campaignId
        ? { campaignId: { equals: campaignId, mode: 'insensitive' as const } }
        : { name: { equals: name, mode: 'insensitive' as const } }),
    },
    select: { id: true },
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

  const existing = await prisma.campaign.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ success: false, error: 'הקמפיין לא נמצא.' }, { status: 404 });
  }

  const name = body.name === undefined ? existing.name : normalizeCampaignText(body.name);
  const campaignId = body.campaignId === undefined ? existing.campaignId : normalizeCampaignText(body.campaignId);
  const source = body.source === undefined ? existing.source : normalizeCampaignText(body.source).toLowerCase();
  const courseId = body.courseId === undefined ? existing.courseId : nullableId(body.courseId);
  const arboxAccountId = body.arboxAccountId === undefined
    ? existing.arboxAccountId
    : nullableId(body.arboxAccountId);
  const isActive = body.isActive === undefined ? existing.isActive : body.isActive;

  if (name.length < 2 || name.length > 160) {
    return NextResponse.json({ success: false, error: 'שם הקמפיין חייב להכיל 2–160 תווים.' }, { status: 400 });
  }
  if (campaignId.length > 200) {
    return NextResponse.json({ success: false, error: 'מזהה הקמפיין ארוך מדי.' }, { status: 400 });
  }
  if (!SOURCE_SET.has(source)) {
    return NextResponse.json({ success: false, error: 'מקור הקמפיין אינו תקין.' }, { status: 400 });
  }
  if (typeof isActive !== 'boolean') {
    return NextResponse.json({ success: false, error: 'מצב הקמפיין אינו תקין.' }, { status: 400 });
  }

  const [course, account] = await Promise.all([
    courseId ? prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }) : null,
    arboxAccountId ? prisma.arboxAccount.findUnique({ where: { id: arboxAccountId }, select: { id: true } }) : null,
  ]);
  if (courseId && !course) {
    return NextResponse.json({ success: false, error: 'הקורס שנבחר אינו קיים.' }, { status: 400 });
  }
  if (arboxAccountId && !account) {
    return NextResponse.json({ success: false, error: 'חשבון Arbox שנבחר אינו קיים.' }, { status: 400 });
  }
  if (await duplicateCampaign(id, source, campaignId, name)) {
    return NextResponse.json({ success: false, error: 'קמפיין זה כבר קיים.' }, { status: 409 });
  }

  const data = await prisma.campaign.update({
    where: { id },
    data: { name, campaignId, source, courseId, arboxAccountId, isActive },
    include: {
      course: { select: { id: true, name: true, isActive: true } },
      arboxAccount: { select: { id: true, name: true, isActive: true } },
    },
  });
  const leadCount = await prisma.lead.count({ where: campaignLeadWhere(data) });

  return NextResponse.json({ success: true, data: { ...data, leadCount } });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const existing = await prisma.campaign.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    return NextResponse.json({ success: false, error: 'הקמפיין לא נמצא.' }, { status: 404 });
  }

  await prisma.campaign.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
