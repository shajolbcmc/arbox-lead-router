import { NextRequest, NextResponse } from 'next/server';
import {
  createArboxAccount,
  getPublicArboxAccounts,
  normalizeArboxAccountInput,
} from '@/lib/modules/arbox-account-service';
import { MASK } from '@/lib/modules/settings-service';

export async function GET() {
  const accounts = await getPublicArboxAccounts();
  return NextResponse.json({ success: true, data: accounts });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const input = normalizeArboxAccountInput(body);

    if (!input.name || !input.baseUrl || !input.apiKey || input.apiKey === MASK) {
      return NextResponse.json(
        { success: false, error: 'נדרשים שם חשבון, Base URL ומפתח API.' },
        { status: 400 }
      );
    }

    const account = await createArboxAccount(input);
    return NextResponse.json({ success: true, data: { ...account, apiKey: MASK } }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'שמירת חשבון Arbox נכשלה.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
