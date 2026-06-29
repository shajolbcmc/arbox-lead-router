// app/api/webhooks/website/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSetting } from '@/lib/modules/settings-service';
import { normalizeWebsitePayload } from '@/lib/modules/lead-normalizer';
import { processLead } from '@/lib/modules/lead-processor';
import { safeLogger } from '@/lib/modules/safe-logger';
import type { WebsiteFormPayload } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    // Verify webhook secret header
    const webhookSecret = await getSetting('webhookSecret');
    if (webhookSecret) {
      const incoming = request.headers.get('x-webhook-secret');
      if (!incoming || incoming !== webhookSecret) {
        safeLogger.warn('website-webhook', 'Invalid or missing x-webhook-secret');
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    // TODO: Add rate limiting here before production deployment

    let payload: WebsiteFormPayload;
    try {
      payload = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const normalized = normalizeWebsitePayload(payload);
    const result = await processLead(normalized);

    return NextResponse.json({ received: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    safeLogger.error('website-webhook', 'Unhandled error', { message });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
