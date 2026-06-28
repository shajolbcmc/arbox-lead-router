import { ok } from '@/lib/api-response';
import { getRawSettingsMap } from '@/modules/settings-service';

export async function POST() {
  const settings = await getRawSettingsMap();
  if (settings.googleSheetsEnabled !== 'true') {
    return ok({ success: true, message: 'Google Sheets logging is disabled.' });
  }

  const missing = ['googleSpreadsheetId', 'googleSheetName', 'googleServiceAccountEmail', 'googlePrivateKey'].filter((key) => !settings[key]);
  if (missing.length) {
    return ok({ success: false, message: `Google Sheets settings incomplete. Missing: ${missing.join(', ')}.` });
  }

  return ok({
    success: true,
    message: 'Google Sheets settings look complete. API write is still a TODO placeholder.'
  });
}
