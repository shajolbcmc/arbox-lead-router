import { prisma } from '@/lib/prisma';

const SECRET_KEYS = ['token', 'secret', 'key', 'authorization', 'password', 'private'];

export function safeJson(value: unknown) {
  try {
    return JSON.stringify(redact(value));
  } catch {
    return JSON.stringify({ error: 'Could not serialize metadata.' });
  }
}

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;

  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    if (SECRET_KEYS.some((secretKey) => lower.includes(secretKey))) {
      output[key] = '[REDACTED]';
    } else {
      output[key] = redact(item);
    }
  }
  return output;
}

export async function logLeadEvent(args: {
  leadId?: string;
  step: string;
  status: string;
  message?: string;
  metadata?: unknown;
}) {
  return prisma.leadEventLog.create({
    data: {
      leadId: args.leadId,
      step: args.step,
      status: args.status,
      message: args.message,
      metadata: args.metadata === undefined ? undefined : safeJson(args.metadata)
    }
  });
}
