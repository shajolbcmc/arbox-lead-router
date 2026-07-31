import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

const PURCHASE_AMOUNT_PATTERN = /^\d{1,12}(?:\.\d{1,2})?$/;

function normalizePurchaseAmount(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  const normalized = String(value).trim();
  if (!PURCHASE_AMOUNT_PATTERN.test(normalized)) return undefined;

  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) return undefined;

  return normalized;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { events: { orderBy: { createdAt: 'asc' } } },
  });
  if (!lead) return NextResponse.json({ success: false, error: 'הליד לא נמצא' }, { status: 404 });
  return NextResponse.json({ success: true, data: lead });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const data: Prisma.LeadUpdateInput = {};

  if (body.status !== undefined) data.status = String(body.status);
  if (body.errorMessage !== undefined) data.errorMessage = String(body.errorMessage);

  if (body.courseId !== undefined) {
    const courseId = body.courseId === null ? '' : String(body.courseId).trim();
    if (!courseId) {
      data.course = { disconnect: true };
      data.courseName = '';
    } else {
      const course = await prisma.course.findFirst({
        where: { id: courseId, isActive: true },
        select: { id: true, name: true },
      });
      if (!course) {
        return NextResponse.json(
          { success: false, error: 'הקורס שנבחר אינו פעיל או אינו קיים.' },
          { status: 400 }
        );
      }
      data.course = { connect: { id: course.id } };
      data.courseName = course.name;
    }
  }

  if (body.purchased !== undefined) {
    if (typeof body.purchased !== 'boolean') {
      return NextResponse.json(
        { success: false, error: 'ערך הרכישה חייב להיות כן או לא.' },
        { status: 400 }
      );
    }
    data.purchased = body.purchased;
    if (!body.purchased) data.purchaseAmount = null;
  }

  if (body.purchaseAmount !== undefined) {
    const purchaseAmount = normalizePurchaseAmount(body.purchaseAmount);
    if (purchaseAmount === undefined) {
      return NextResponse.json(
        { success: false, error: 'סכום הרכישה חייב להיות מספר שאינו שלילי עם עד שתי ספרות אחרי הנקודה.' },
        { status: 400 }
      );
    }

    if (body.purchased === false && purchaseAmount !== null) {
      return NextResponse.json(
        { success: false, error: 'לא ניתן לשמור סכום כאשר הרכישה מסומנת כלא.' },
        { status: 400 }
      );
    }

    data.purchaseAmount = purchaseAmount;
    if (purchaseAmount !== null && body.purchased === undefined) data.purchased = true;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json(
      { success: false, error: 'לא נשלחו שדות לעדכון.' },
      { status: 400 }
    );
  }

  try {
    const updated = await prisma.lead.update({ where: { id }, data });
    return NextResponse.json({ success: true, data: updated });
  } catch {
    return NextResponse.json(
      { success: false, error: 'עדכון הליד נכשל.' },
      { status: 500 }
    );
  }
}
