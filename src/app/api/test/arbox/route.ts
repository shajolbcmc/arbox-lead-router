import { ok } from '@/lib/api-response';
import { testArboxConnection } from '@/modules/arbox-client';

export async function POST() {
  const result = await testArboxConnection();
  return ok(result);
}
