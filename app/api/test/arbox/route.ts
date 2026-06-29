// app/api/test/arbox/route.ts
import { NextResponse } from 'next/server';
import { testArboxConnection } from '@/lib/modules/arbox-client';

export async function POST() {
  const result = await testArboxConnection();
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
