import { fail, ok } from '@/lib/api-response';
import { getSettingValue } from '@/modules/settings-service';
import { verifyFacebookSignature } from '@/modules/facebook-signature';
import { normalizeFacebookLead } from '@/modules/lead-normalizer';
import { processLead } from '@/modules/lead-processor';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  const expectedToken = await getSettingValue('facebookVerifyToken');

  if (mode === 'subscribe' && challenge && expectedToken && token === expectedToken) {
    return new Response(challenge, { status: 200 });
  }

  return fail('Facebook webhook verification failed.', 403);
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const appSecret = await getSettingValue('facebookAppSecret');
    const signature = request.headers.get('x-hub-signature-256');

    if (appSecret && !verifyFacebookSignature(rawBody, signature, appSecret)) {
      return fail('Invalid Facebook webhook signature.', 401);
    }

    const payload = JSON.parse(rawBody);
    const lead = normalizeFacebookLead(payload);
    const result = await processLead(lead);
    return ok(result, { status: 201 });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Facebook webhook failed.');
  }
}
