import { NextRequest, NextResponse } from 'next/server';
import {
  deleteArboxAccount,
  getArboxAccount,
  normalizeArboxAccountInput,
  updateArboxAccount,
} from '@/lib/modules/arbox-account-service';
import { MASK } from '@/lib/modules/settings-service';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const account = await getArboxAccount(id);
  if (!account) {
    return NextResponse.json({ success: false, error: 'חשבון Arbox לא נמצא.' }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: { ...account, apiKey: account.apiKey ? MASK : '' } });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json() as Record<string, unknown>;
    const input = normalizeArboxAccountInput(body);

    if (!input.name || !input.baseUrl || !input.apiKey) {
      return NextResponse.json(
        { success: false, error: 'נדרשים שם חשבון, Base URL ומפתח API.' },
        { status: 400 }
      );
    }

    const account = await updateArboxAccount(id, input);
    return NextResponse.json({ success: true, data: { ...account, apiKey: account.apiKey ? MASK : '' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'עדכון חשבון Arbox נכשל.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await deleteArboxAccount(id);
    return NextResponse.json({ success: true, message: 'חשבון Arbox נמחק.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'מחיקת חשבון Arbox נכשלה.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
