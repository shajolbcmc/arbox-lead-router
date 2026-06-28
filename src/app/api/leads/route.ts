import { prisma } from '@/lib/prisma';
import { ok } from '@/lib/api-response';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const status = url.searchParams.get('status') || undefined;
  const source = url.searchParams.get('source') || undefined;
  const branch = url.searchParams.get('branch') || undefined;

  const leads = await prisma.lead.findMany({
    where: {
      status,
      source,
      resolvedBranchId: branch
    },
    orderBy: { createdAt: 'desc' },
    take: 100
  });

  return ok(leads);
}
