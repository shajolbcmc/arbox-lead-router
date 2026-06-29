import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';

export async function GET() {
  const branches = await prisma.branch.findMany({ orderBy: { name: 'asc' } });
  return NextResponse.json({ success: true, data: branches });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { name, arboxBranchId, isActive = true } = body;
  if (!name || !arboxBranchId)
    return NextResponse.json({ success: false, error: 'Name and Arbox Branch ID are required.' }, { status: 400 });
  const branch = await prisma.branch.create({ data: { name, arboxBranchId, isActive } });
  return NextResponse.json({ success: true, data: branch }, { status: 201 });
}
