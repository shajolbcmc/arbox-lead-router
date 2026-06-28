import { prisma } from '@/lib/prisma';
import { fail, ok, readJson } from '@/lib/api-response';

export async function PUT(request: Request, context: { params: { id: string } }) {
  try {
    const payload = await readJson<{ name?: string; arboxBranchId?: string; isActive?: boolean }>(request);
    const branch = await prisma.branch.update({
      where: { id: context.params.id },
      data: {
        name: payload.name?.trim(),
        arboxBranchId: payload.arboxBranchId?.trim() || null,
        isActive: payload.isActive
      }
    });
    return ok(branch);
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not update branch.');
  }
}

export async function DELETE(_request: Request, context: { params: { id: string } }) {
  try {
    await prisma.branch.delete({ where: { id: context.params.id } });
    return ok({ deleted: true });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not delete branch.');
  }
}
