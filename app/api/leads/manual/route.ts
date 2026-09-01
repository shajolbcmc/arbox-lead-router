import { NextRequest, NextResponse } from 'next/server';
import { normalizeManualPayload } from '@/lib/modules/lead-normalizer';
import { processLead } from '@/lib/modules/lead-processor';
import { safeLogger } from '@/lib/modules/safe-logger';
import type { ManualDestinationSelection } from '@/lib/types';
import { prisma } from '@/lib/prisma/client';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function POST(request: NextRequest) {
  try {
    let body: Record<string, unknown>;
    try {
      body = await request.json() as Record<string, unknown>;
    } catch {
      return NextResponse.json({ success: false, error: 'נתוני הבקשה אינם תקינים' }, { status: 400 });
    }

    const manualDestination: ManualDestinationSelection = {
      arboxAccountId: text(body.arboxAccountId),
      branchId: text(body.branchId),
      assigneeId: text(body.assigneeId),
      sourceId: text(body.sourceId),
      statusId: text(body.statusId),
    };

    if (!manualDestination.arboxAccountId || !manualDestination.branchId || !manualDestination.assigneeId) {
      return NextResponse.json(
        { success: false, error: 'יש לבחור חשבון Arbox, סניף ואיש צוות.' },
        { status: 400 }
      );
    }

    const managedCampaignId = text(body.managedCampaignId);
    if (managedCampaignId) {
      const campaign = await prisma.campaign.findFirst({
        where: { id: managedCampaignId, isActive: true },
        select: { campaignId: true, name: true, source: true, courseId: true },
      });
      if (!campaign) {
        return NextResponse.json(
          { success: false, error: 'הקמפיין שנבחר אינו פעיל או אינו קיים.' },
          { status: 400 }
        );
      }
      body.campaignId = campaign.campaignId;
      body.campaignName = campaign.name;
      if (campaign.source) body.source = campaign.source;
      if (!text(body.courseId) && campaign.courseId) body.courseId = campaign.courseId;
    }

    const courseId = text(body.courseId);
    if (courseId) {
      const course = await prisma.course.findFirst({
        where: { id: courseId, isActive: true },
        select: { id: true },
      });
      if (!course) {
        return NextResponse.json(
          { success: false, error: 'הקורס שנבחר אינו פעיל או אינו קיים.' },
          { status: 400 }
        );
      }
    }

    const normalized = normalizeManualPayload(body);
    const result = await processLead(normalized, manualDestination);

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'שגיאה לא ידועה';
    safeLogger.error('manual-lead', 'Unhandled error', { message });
    return NextResponse.json({ success: false, error: 'שגיאת שרת פנימית' }, { status: 500 });
  }
}
