import { prisma } from '@/lib/prisma';
import { fail, ok, readJson } from '@/lib/api-response';

export async function PUT(request: Request, context: { params: { id: string } }) {
  try {
    const payload = await readJson<{ name?: string; priority?: number; field?: string; operator?: string; value?: string; branchId?: string; isActive?: boolean }>(request);
    const rule = await prisma.routingRule.update({
      where: { id: context.params.id },
      data: {
        name: payload.name?.trim(),
        priority: payload.priority === undefined ? undefined : Number(payload.priority),
        field: payload.field,
        operator: payload.operator,
        value: payload.value?.trim(),
        branchId: payload.branchId,
        isActive: payload.isActive
      }
    });
    return ok(rule);
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not update routing rule.');
  }
}

export async function DELETE(_request: Request, context: { params: { id: string } }) {
  try {
    await prisma.routingRule.delete({ where: { id: context.params.id } });
    return ok({ deleted: true });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not delete routing rule.');
  }
}
