import { prisma } from '@/lib/prisma/client';
import type { LeadData, DuplicateResult } from '@/lib/types';

export async function checkDuplicate(lead: LeadData): Promise<DuplicateResult> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const existing = await prisma.lead.findFirst({
    where: {
      OR: [{ phone: lead.phone }, { email: lead.email }],
      status: { in: ['sent', 'pending'] },
      createdAt: { gte: thirtyDaysAgo },
    },
    select: { id: true },
  });

  if (existing) return { isDuplicate: true, existingLeadId: existing.id };
  return { isDuplicate: false };
}
