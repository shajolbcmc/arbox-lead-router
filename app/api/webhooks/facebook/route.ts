// app/api/webhooks/facebook/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSetting } from '@/lib/modules/settings-service';
import { normalizeFacebookPayload } from '@/lib/modules/lead-normalizer';
import { processLead } from '@/lib/modules/lead-processor';
import { safeLogger } from '@/lib/modules/safe-logger';
import type { FacebookWebhookPayload } from '@/lib/types';
import crypto from 'crypto';

// GET: Facebook webhook verification handshake
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const verifyToken = await getSetting('facebookVerifyToken');

  if (!verifyToken) {
    safeLogger.warn('facebook-webhook', 'Verify token not configured in settings');
    return new NextResponse('Verify token not configured', { status: 500 });
  }

  if (mode === 'subscribe' && token === verifyToken) {
    safeLogger.info('facebook-webhook', 'Webhook verified');
    return new NextResponse(challenge, { status: 200 });
  }

  safeLogger.warn('facebook-webhook', 'Webhook verification failed', { mode, tokenMatch: token === verifyToken });
  return new NextResponse('Forbidden', { status: 403 });
}

// POST: Receive lead from Facebook Lead Ads
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const appSecret = await getSetting('facebookAppSecret');

    // Verify X-Hub-Signature-256 if app secret is set
    if (appSecret) {
      const signature = request.headers.get('x-hub-signature-256');
      if (!signature) {
        safeLogger.warn('facebook-webhook', 'Missing X-Hub-Signature-256');
        return NextResponse.json({ error: 'Missing signature' }, { status: 401 });
      }
      const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
      if (signature !== expected) {
        safeLogger.warn('facebook-webhook', 'Invalid Facebook signature');
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
      }
    }

    let payload: FacebookWebhookPayload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    if (payload.object !== 'page') {
      return NextResponse.json({ received: true, skipped: 'not a page event' });
    }

    // Process each entry
    const results = [];
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'leadgen') continue;
        const normalized = normalizeFacebookPayload({
          object: 'page',
          entry: [{ ...entry, changes: [change] }],
        });
        const result = await processLead(normalized);
        results.push(result);
      }
    }

    return NextResponse.json({ received: true, processed: results.length, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    safeLogger.error('facebook-webhook', 'Unhandled error', { message });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
