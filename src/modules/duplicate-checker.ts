import { prisma } from '@/lib/prisma';
import type { LeadData } from '@/types/lead';

export async function findDuplicateLead(lead: LeadData, currentLeadId?: string) {
  const OR = [];
  if (lead.phone) OR.push({ phone: lead.phone });
  if (lead.email) OR.push({ email: lead.email });

  if (!OR.length) return null;

  return prisma.lead.findFirst({
    where: {
      id: currentLeadId ? { not: currentLeadId } : undefined,
      OR
    },
    orderBy: { createdAt: 'asc' }
  });
}
