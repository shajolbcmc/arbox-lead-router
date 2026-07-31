import { NextRequest, NextResponse } from 'next/server';
import { testArboxConnection } from '@/lib/modules/arbox-client';

export async function POST(request: NextRequest) {
  let accountId = '';
  try {
    const body = await request.json() as { accountId?: string };
    accountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
  } catch {
    accountId = '';
  }

  const result = await testArboxConnection(accountId || undefined);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
