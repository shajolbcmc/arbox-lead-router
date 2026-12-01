import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma/client';
import type { FacebookWebhookPayload } from '@/lib/types';
import { normalizeFacebookPayload } from './lead-normalizer';
import { processLead } from './lead-processor';
import { validateLead } from './lead-validator';
import type { FacebookSettings } from './facebook-graph';

export interface FacebookDelivery {
  receivedAt: string;
  formId: string;
  facebookLeadId: string;
  status: 'received' | 'delivered' | 'skipped' | 'invalid' | 'error';
  message: string;
  fields?: string[];
  code?: number;
  subcode?: number;
  reference?: string;
}

function deliveryKey(settings: FacebookSettings) {
  const id = createHash('sha256')
    .update(JSON.stringify([settings.facebookPageId, settings.facebookAppId]))
    .digest('hex');
  return `facebookDelivery:${id}`;
}

export async function readFacebookDelivery(settings: FacebookSettings): Promise<FacebookDelivery | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: deliveryKey(settings) } });
  return row ? JSON.parse(row.value) as FacebookDelivery : null;
}

export async function recordFacebookDelivery(settings: FacebookSettings, event: FacebookDelivery) {
  const key = deliveryKey(settings);
  const value = JSON.stringify(event);
  const received = new Date(event.receivedAt);
  await prisma.$executeRaw`
    INSERT INTO "AppSetting" ("id", "key", "value", "createdAt", "updatedAt")
    VALUES (${key}, ${key}, ${value}, ${received}, ${received})
    ON CONFLICT ("key") DO UPDATE
    SET "value" = EXCLUDED."value", "updatedAt" = EXCLUDED."updatedAt"
    WHERE EXCLUDED."updatedAt" >= "AppSetting"."updatedAt"
  `;
}

function findFacebookLead(leadId: string) {
  return prisma.lead.findUnique({
    where: { facebookLeadId: leadId },
    select: { id: true, status: true, fullName: true, phone: true },
  });
}

function existingDelivery(lead: Awaited<ReturnType<typeof findFacebookLead>>) {
  return {
    outcome: 'existing' as const, id: lead?.id, status: lead?.status,
    hasContact: Boolean(lead?.fullName && lead.phone),
  };
}

export async function saveFacebookLead(payload: FacebookWebhookPayload, leadId: string, options: {
  dashboardOnly?: boolean;
  formName?: string;
} = {}) {
  const existing = await findFacebookLead(leadId);
  if (existing) return existingDelivery(existing);
  const lead = normalizeFacebookPayload(payload);
  lead.formName = options.formName ?? '';
  const validation = validateLead(lead);
  if (options.dashboardOnly && !validation.valid) {
    return { outcome: 'invalid' as const, status: 'invalid', hasContact: false };
  }
  try {
    const result = await processLead(lead, undefined, { leadId, dashboardOnly: options.dashboardOnly });
    return {
      outcome: result.status === 'invalid' ? 'invalid' as const : 'added' as const,
      id: result.leadId,
      status: result.status,
      hasContact: validation.valid,
    };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' &&
      Array.isArray(error.meta?.target) && error.meta.target.includes('facebookLeadId')) {
      return existingDelivery(await findFacebookLead(leadId));
    }
    throw error;
  }
}
