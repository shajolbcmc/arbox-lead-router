// app/api/leads/manual/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { normalizeManualPayload } from '@/lib/modules/lead-normalizer';
import { processLead } from '@/lib/modules/lead-processor';
import { safeLogger } from '@/lib/modules/safe-logger';

export async function POST(request: NextRequest) {
  try {
    let body: Record<string, string>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
    }

    const normalized = normalizeManualPayload(body);
    const result = await processLead(normalized);

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    safeLogger.error('manual-lead', 'Unhandled error', { message });
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
