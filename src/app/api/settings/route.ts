import { fail, ok, readJson } from '@/lib/api-response';
import { getSettingsForClient, saveSettings } from '@/modules/settings-service';

export async function GET() {
  return ok(await getSettingsForClient());
}

export async function PUT(request: Request) {
  try {
    const payload = await readJson<Record<string, unknown>>(request);
    const settings = await saveSettings(payload);
    return ok(settings);
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'Could not save settings.');
  }
}
