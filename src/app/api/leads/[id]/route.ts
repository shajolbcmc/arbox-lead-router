import { prisma } from '@/lib/prisma';
import { fail, ok, readJson } from '@/lib/api-response';
import { logLeadEvent } from '@/modules/safe-logger';

export async function GET(_request: Request, context: { params: { id: string } }) {
  const lead = await prisma.lead.findUnique({
    where: { id: context.params.id },
    include: { events: { orderBy: { createdAt: 'asc' } } }
  });

  if (!lead) return fail('Lead not found.', 404);
  return ok(lead);
}


export async function PUT(request: Request, context: { params: { id: string } }) {
  try {
    const payload = await readJson<{ status?: string; errorMessage?: string }>(request);
    const allowed = ['pending', 'sent', 'failed', 'duplicate', 'invalid'];
    if (!payload.status || !allowed.includes(payload.status)) {
      return fail('Invalid status.');
    }

    const lead = await prisma.lead.update({
      where: { id: context.params.id },
      data: {
        status: payload.status,
        errorMessage: payload.errorMessage ?? null
      }
    });

    await logLeadEvent({
      leadId: context.params.id,
      step: 'manual_status_update',
      status: 'success',
      message: `Status manually changed to ${payload.status}.`
    });

    return ok(lead);
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not update lead.', 400);
  }
}
