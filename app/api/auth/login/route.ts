// app/api/auth/login/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE_SECONDS,
  createAdminSessionValue,
  isAuthConfigured,
} from '@/lib/auth/session';

export async function POST(request: NextRequest) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { success: false, error: 'גישת המנהל אינה מוגדרת.' },
      { status: 500 }
    );
  }

  let body: { password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'נתוני הבקשה אינם תקינים.' }, { status: 400 });
  }

  if (!body.password || body.password !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ success: false, error: 'הסיסמה שגויה.' }, { status: 401 });
  }

  const response = NextResponse.json({ success: true, message: 'הכניסה הצליחה.' });
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: await createAdminSessionValue(),
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  });

  return response;
}
