// app/api/leads/[id]/retry/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { retryLead } from '@/lib/modules/lead-processor';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const result = await retryLead(id);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
