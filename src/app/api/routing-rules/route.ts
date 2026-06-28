import { prisma } from '@/lib/prisma';
import { fail, ok, readJson } from '@/lib/api-response';

const fields = ['source', 'campaign_name', 'form_name', 'city', 'selected_branch'];
const operators = ['equals', 'contains', 'starts_with', 'regex'];

export async function GET() {
  const rules = await prisma.routingRule.findMany({ include: { branch: true }, orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }] });
  return ok(rules);
}

export async function POST(request: Request) {
  try {
    const payload = await readJson<{ name?: string; priority?: number; field?: string; operator?: string; value?: string; branchId?: string; isActive?: boolean }>(request);

    if (!payload.name?.trim()) return fail('Rule name is required.');
    if (!payload.field || !fields.includes(payload.field)) return fail('Invalid routing field.');
    if (!payload.operator || !operators.includes(payload.operator)) return fail('Invalid routing operator.');
    if (!payload.value?.trim()) return fail('Rule value is required.');
    if (!payload.branchId) return fail('Target branch is required.');

    const rule = await prisma.routingRule.create({
      data: {
        name: payload.name.trim(),
        priority: Number(payload.priority ?? 100),
        field: payload.field,
        operator: payload.operator,
        value: payload.value.trim(),
        branchId: payload.branchId,
        isActive: payload.isActive ?? true
      }
    });

    return ok(rule, { status: 201 });
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not create routing rule.');
  }
}
