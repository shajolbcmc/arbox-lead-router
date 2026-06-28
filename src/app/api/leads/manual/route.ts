import { fail, ok, readJson } from '@/lib/api-response';
import { normalizeManualLead } from '@/modules/lead-normalizer';
import { processLead } from '@/modules/lead-processor';

export async function POST(request: Request) {
  try {
    const payload = await readJson(request);
    const lead = normalizeManualLead(payload);
    const result = await processLead(lead);
    return ok(result, { status: 201 });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Manual lead submission failed.');
  }
}
