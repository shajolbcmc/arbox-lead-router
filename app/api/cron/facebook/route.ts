import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { syncFacebookLeads } from '@/lib/modules/facebook-sync';
import { getSettings } from '@/lib/modules/settings-service';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret ?? ''}`);
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await syncFacebookLeads(await getSettings());
  if (result.error) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result, {
    status: result.forms.some(form => form.error) ? 503 : 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
