import { fail, ok } from '@/lib/api-response';
import { retryLead } from '@/modules/lead-processor';

export async function POST(_request: Request, context: { params: { id: string } }) {
  try {
    const lead = await retryLead(context.params.id);
    return ok(lead);
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Retry failed.');
  }
}
