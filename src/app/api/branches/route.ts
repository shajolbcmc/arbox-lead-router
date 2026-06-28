import { prisma } from '@/lib/prisma';
import { fail, ok, readJson } from '@/lib/api-response';

export async function GET() {
  const branches = await prisma.branch.findMany({ orderBy: { name: 'asc' } });
  return ok(branches);
}

export async function POST(request: Request) {
  try {
    const payload = await readJson<{ name?: string; arboxBranchId?: string; isActive?: boolean }>(request);
    if (!payload.name?.trim()) return fail('Branch name is required.');

    const branch = await prisma.branch.create({
      data: {
        name: payload.name.trim(),
        arboxBranchId: payload.arboxBranchId?.trim() || null,
        isActive: payload.isActive ?? true
      }
    });
    return ok(branch, { status: 201 });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not create branch.');
  }
}
