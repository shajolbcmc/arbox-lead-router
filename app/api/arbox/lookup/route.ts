import { NextResponse } from 'next/server';
import { fetchArboxLookups } from '@/lib/modules/arbox-client';

export async function POST() {
  const result = await fetchArboxLookups();
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
