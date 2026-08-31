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

async function validateRelations(courseId: string | null, arboxAccountId: string | null) {
  const [course, account] = await Promise.all([
    courseId ? prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }) : null,
    arboxAccountId ? prisma.arboxAccount.findUnique({ where: { id: arboxAccountId }, select: { id: true } }) : null,
  ]);
  if (courseId && !course) return 'הקורס שנבחר אינו קיים.';
  if (arboxAccountId && !account) return 'חשבון Arbox שנבחר אינו קיים.';
  return '';
}

async function duplicateCampaign(source: string, campaignId: string, name: string) {
  return prisma.campaign.findFirst({
    where: {
      source,
      ...(campaignId
        ? { campaignId: { equals: campaignId, mode: 'insensitive' as const } }
        : { name: { equals: name, mode: 'insensitive' as const } }),
    },
    select: { id: true },
  });
}

export async function GET(request: NextRequest) {
  const includeLeadCounts = new URL(request.url).searchParams.get('includeLeadCounts') !== 'false';
  const campaigns = await prisma.campaign.findMany({
    include: {
      course: { select: { id: true, name: true, isActive: true } },
      arboxAccount: { select: { id: true, name: true, isActive: true } },
    },
    orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }, { name: 'asc' }],
  });

  if (!includeLeadCounts) {
    return NextResponse.json({
      success: true,
      data: campaigns.map(campaign => ({ ...campaign, leadCount: 0 })),
    });
  }

  const data = await Promise.all(campaigns.map(async campaign => ({
    ...campaign,
    leadCount: await prisma.lead.count({ where: campaignLeadWhere(campaign) }),
  })));

  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: 'נתוני הבקשה אינם תקינים.' }, { status: 400 });
  }

  const name = normalizeCampaignText(body.name);
  const campaignId = normalizeCampaignText(body.campaignId);
  const source = normalizeCampaignText(body.source).toLowerCase();
  const courseId = nullableId(body.courseId);
  const arboxAccountId = nullableId(body.arboxAccountId);

  if (name.length < 2 || name.length > 160) {
    return NextResponse.json({ success: false, error: 'שם הקמפיין חייב להכיל 2–160 תווים.' }, { status: 400 });
  }
  if (campaignId.length > 200) {
    return NextResponse.json({ success: false, error: 'מזהה הקמפיין ארוך מדי.' }, { status: 400 });
  }
  if (!SOURCE_SET.has(source)) {
    return NextResponse.json({ success: false, error: 'מקור הקמפיין אינו תקין.' }, { status: 400 });
  }

  const relationError = await validateRelations(courseId, arboxAccountId);
  if (relationError) {
    return NextResponse.json({ success: false, error: relationError }, { status: 400 });
  }
  if (await duplicateCampaign(source, campaignId, name)) {
    return NextResponse.json({ success: false, error: 'קמפיין זה כבר קיים.' }, { status: 409 });
  }

  const data = await prisma.campaign.create({
    data: {
      name,
      campaignId,
      source,
      courseId,
      arboxAccountId,
      isActive: body.isActive !== false,
    },
    include: {
      course: { select: { id: true, name: true, isActive: true } },
      arboxAccount: { select: { id: true, name: true, isActive: true } },
    },
  });

  return NextResponse.json({ success: true, data: { ...data, leadCount: 0 } }, { status: 201 });
}
