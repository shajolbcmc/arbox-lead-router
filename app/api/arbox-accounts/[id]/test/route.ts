import { NextRequest, NextResponse } from 'next/server';
import { testArboxConnection } from '@/lib/modules/arbox-client';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const result = await testArboxConnection(id);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
