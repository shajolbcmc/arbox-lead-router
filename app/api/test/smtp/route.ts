import { NextRequest, NextResponse } from 'next/server';
import type { AppSettings } from '@/lib/types';
import { MASK } from '@/lib/modules/settings-service';
import { testSmtpConnection } from '@/lib/modules/smtp-notification-service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: Partial<AppSettings> = {};
  try {
    body = await request.json() as Partial<AppSettings>;
  } catch {
    body = {};
  }

  const filtered: Partial<AppSettings> = {};
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === 'string' && value !== MASK) {
      (filtered as Record<string, string>)[key] = value;
    }
  }

  const result = await testSmtpConnection(filtered);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
