import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

const MAX_NOTE_LENGTH = 4000;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const lead = await prisma.lead.findUnique({ where: { id }, select: { id: true } });
  if (!lead) return NextResponse.json({ success: false, error: 'הליד לא נמצא.' }, { status: 404 });

  const notes = await prisma.leadNote.findMany({
    where: { leadId: id },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, data: notes });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json().catch(() => null) as { content?: unknown } | null;
  const content = typeof body?.content === 'string' ? body.content.trim() : '';

  if (!content) {
    return NextResponse.json({ success: false, error: 'יש להזין הערה.' }, { status: 400 });
  }
  if (content.length > MAX_NOTE_LENGTH) {
    return NextResponse.json(
      { success: false, error: `הערה יכולה להכיל עד ${MAX_NOTE_LENGTH} תווים.` },
      { status: 400 }
    );
  }

  const lead = await prisma.lead.findUnique({ where: { id }, select: { id: true } });
  if (!lead) return NextResponse.json({ success: false, error: 'הליד לא נמצא.' }, { status: 404 });

  const note = await prisma.leadNote.create({
    data: { leadId: id, content },
  });

  return NextResponse.json({ success: true, data: note }, { status: 201 });
}
