// app/api/settings/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getPublicSettings, saveSettings, MASK } from '@/lib/modules/settings-service';
import type { AppSettings } from '@/lib/types';

export async function GET() {
  const settings = await getPublicSettings();
  return NextResponse.json({ success: true, data: settings });
}

export async function PUT(request: NextRequest) {
  let body: Partial<AppSettings>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 });
  }

  // Strip masked values — don't overwrite real secrets with "••••••••"
  const filtered: Partial<AppSettings> = {};
  for (const [key, value] of Object.entries(body)) {
    if (value !== MASK) {
      (filtered as Record<string, string>)[key] = value as string;
    }
  }

  await saveSettings(filtered);
  const updated = await getPublicSettings();
  return NextResponse.json({ success: true, data: updated, message: 'Settings saved.' });
}
