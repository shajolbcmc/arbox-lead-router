import { fail, ok, readJson } from '@/lib/api-response';
import { getSettingValue } from '@/modules/settings-service';
import { normalizeWebsiteLead } from '@/modules/lead-normalizer';
import { processLead } from '@/modules/lead-processor';

export async function POST(request: Request) {
  try {
    const expectedSecret = await getSettingValue('websiteWebhookSecret');
    const receivedSecret = request.headers.get('x-webhook-secret');

    if (expectedSecret && receivedSecret !== expectedSecret) {
      return fail('Invalid website webhook secret.', 401);
    }

    const payload = await readJson(request);
    const lead = normalizeWebsiteLead(payload);
    const result = await processLead(lead);
    return ok(result, { status: 201 });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Website webhook failed.');
  }
}
