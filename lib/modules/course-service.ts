import { prisma } from '@/lib/prisma/client';
import type { CourseResolution, LeadData } from '@/lib/types';
import { resolveManagedCampaignCourse } from '@/lib/modules/campaign-service';

function normalized(value: string | undefined): string {
  return (value ?? '').trim().toLocaleLowerCase('en-US');
}

function mappingScore(
  mapping: { source: string; campaignId: string; campaignName: string },
  lead: Pick<LeadData, 'source' | 'campaignId' | 'campaignName'>
): number {
  const mappingSource = normalized(mapping.source);
  const leadSource = normalized(lead.source);
  if (mappingSource && mappingSource !== leadSource) return -1;

  const mappingCampaignId = normalized(mapping.campaignId);
  const leadCampaignId = normalized(lead.campaignId);
  const mappingCampaignName = normalized(mapping.campaignName);
  const leadCampaignName = normalized(lead.campaignName);

  if (mappingCampaignId && mappingCampaignId !== leadCampaignId) return -1;
  if (mappingCampaignName && mappingCampaignName !== leadCampaignName) return -1;
  if (!mappingCampaignId && !mappingCampaignName) return -1;

  return (mappingSource ? 4 : 0) + (mappingCampaignId ? 8 : 0) + (mappingCampaignName ? 6 : 0);
}

export async function resolveCourseForLead(lead: LeadData): Promise<CourseResolution> {
  if (lead.courseId) {
    const selected = await prisma.course.findFirst({
      where: { id: lead.courseId, isActive: true },
      select: { id: true, name: true },
    });
    if (!selected) throw new Error('הקורס שנבחר אינו פעיל או אינו קיים.');
    return { courseId: selected.id, courseName: selected.name };
  }

  if (!lead.campaignId.trim() && !lead.campaignName.trim()) {
    return { courseId: null, courseName: '' };
  }

  const managedCampaign = await resolveManagedCampaignCourse(lead);
  if (managedCampaign?.course) {
    return {
      courseId: managedCampaign.course.id,
      courseName: managedCampaign.course.name,
    };
  }

  const campaignCandidates = [
    ...(lead.campaignId.trim() ? [{ campaignId: lead.campaignId.trim() }] : []),
    ...(lead.campaignName.trim() ? [{ campaignName: { equals: lead.campaignName.trim(), mode: 'insensitive' as const } }] : []),
  ];

  const mappings = await prisma.campaignCourseMapping.findMany({
    where: {
      isActive: true,
      course: { isActive: true },
      AND: [
        { OR: [{ source: '' }, { source: lead.source }] },
        { OR: campaignCandidates },
      ],
    },
    include: { course: { select: { id: true, name: true } } },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });

  let best: (typeof mappings)[number] | undefined;
  let bestScore = -1;
  for (const mapping of mappings) {
    const score = mappingScore(mapping, lead);
    if (score > bestScore) {
      best = mapping;
      bestScore = score;
    }
  }

  return best
    ? { courseId: best.course.id, courseName: best.course.name, mappingId: best.id }
    : { courseId: null, courseName: '' };
}
