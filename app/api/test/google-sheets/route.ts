// app/api/test/google-sheets/route.ts
import { NextResponse } from 'next/server';
import { testSheetsConnection } from '@/lib/modules/sheets-logger';

export async function POST() {
  const result = await testSheetsConnection();
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
