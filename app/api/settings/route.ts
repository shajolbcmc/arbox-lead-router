// app/api/settings/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getPublicSettings, getSettings, saveSettings, MASK } from '@/lib/modules/settings-service';
import type { AppSettings } from '@/lib/types';
import { validateSmtpSettings } from '@/lib/modules/smtp-notification-service';

export const runtime = 'nodejs';

export async function GET() {
  const settings = await getPublicSettings();
  return NextResponse.json({ success: true, data: settings });
}

export async function PUT(request: NextRequest) {
  let body: Partial<AppSettings>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'נתוני הבקשה אינם תקינים' }, { status: 400 });
  }

  // Strip masked values — don't overwrite real secrets with "••••••••"
  const filtered: Partial<AppSettings> = {};
  for (const [key, value] of Object.entries(body)) {
    if (value !== MASK) {
      (filtered as Record<string, string>)[key] = value as string;
    }
  }

  const current = await getSettings();
  const merged = { ...current, ...filtered, appLanguage: 'he' as const };
  if (merged.smtpEnabled === 'true') {
    const smtpValidation = validateSmtpSettings(merged);
    if (!smtpValidation.valid) {
      return NextResponse.json({ success: false, error: smtpValidation.error }, { status: 400 });
    }
  }

  await saveSettings(filtered);
  const updated = await getPublicSettings();
  return NextResponse.json({ success: true, data: updated, message: 'ההגדרות נשמרו.' });
}
