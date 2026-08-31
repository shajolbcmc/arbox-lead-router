import type { Campaign, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma/client';
import type { LeadData } from '@/lib/types';

export const CAMPAIGN_SOURCES = [
  '',
  'facebook',
  'website',
  'manual',
  'landing_page',
  'rav_messer',
  'other',
  'unknown',
] as const;

export type CampaignSource = typeof CAMPAIGN_SOURCES[number];

export function normalizeCampaignText(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function normalized(value: string | undefined): string {
  return (value ?? '').trim().toLocaleLowerCase('en-US');
}

export function campaignMatchesLead(
  campaign: Pick<Campaign, 'source' | 'campaignId' | 'name'>,
  lead: Pick<LeadData, 'source' | 'campaignId' | 'campaignName'>
): boolean {
  if (normalized(campaign.source) && normalized(campaign.source) !== normalized(lead.source)) return false;

  const campaignId = normalized(campaign.campaignId);
  const leadCampaignId = normalized(lead.campaignId);
  if (campaignId) return campaignId === leadCampaignId;

  const campaignName = normalized(campaign.name);
  const leadCampaignName = normalized(lead.campaignName);
  return Boolean(campaignName) && campaignName === leadCampaignName;
}

export function campaignLeadWhere(
  campaign: Pick<Campaign, 'source' | 'campaignId' | 'name'>
): Prisma.LeadWhereInput {
  const and: Prisma.LeadWhereInput[] = [];
  if (campaign.source.trim()) {
    and.push({ source: campaign.source.trim() });
  }

  if (campaign.campaignId.trim()) {
    and.push({ campaignId: campaign.campaignId.trim() });
  } else {
    and.push({ campaignName: { equals: campaign.name.trim(), mode: 'insensitive' } });
  }

  return { AND: and };
}

export async function getCampaignLeadWhere(id: string): Promise<Prisma.LeadWhereInput | null> {
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    select: { source: true, campaignId: true, name: true },
  });
  return campaign ? campaignLeadWhere(campaign) : null;
}

export async function resolveManagedCampaignCourse(
  lead: Pick<LeadData, 'source' | 'campaignId' | 'campaignName'>
) {
  if (!lead.campaignId.trim() && !lead.campaignName.trim()) return null;

  const candidates = await prisma.campaign.findMany({
    where: {
      isActive: true,
      AND: [{ OR: [{ source: '' }, { source: lead.source }] }],
      courseId: { not: null },
      course: { isActive: true },
      OR: [
        ...(lead.campaignId.trim() ? [{ campaignId: lead.campaignId.trim() }] : []),
        ...(lead.campaignName.trim()
          ? [{ name: { equals: lead.campaignName.trim(), mode: 'insensitive' as const } }]
          : []),
      ],
    },
    include: { course: { select: { id: true, name: true } } },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });

  return candidates.find(campaign => campaignMatchesLead(campaign, lead)) ?? null;
}
