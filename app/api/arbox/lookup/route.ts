import { NextRequest, NextResponse } from 'next/server';
import { fetchArboxDestinationLookups, fetchArboxLookups } from '@/lib/modules/arbox-client';

export async function POST(request: NextRequest) {
  let accountId = '';
  let scope = '';

  try {
    const body = await request.json() as { accountId?: string; scope?: string };
    accountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
    scope = typeof body.scope === 'string' ? body.scope.trim() : '';
  } catch {
    accountId = '';
    scope = '';
  }

  const result = scope === 'destination' && accountId
    ? await fetchArboxDestinationLookups(accountId)
    : await fetchArboxLookups(accountId || undefined);

  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
