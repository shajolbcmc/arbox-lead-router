import { getRawSettingsMap } from '@/modules/settings-service';
import type { LeadData } from '@/types/lead';

export async function logLeadToGoogleSheets(args: {
  leadId: string;
  lead: LeadData;
  status: string;
  branchName?: string | null;
  message?: string | null;
}) {
  const settings = await getRawSettingsMap();

  if (settings.googleSheetsEnabled !== 'true') {
    return { skipped: true, message: 'Google Sheets logging is disabled.' };
  }

  const missing = ['googleSpreadsheetId', 'googleSheetName', 'googleServiceAccountEmail', 'googlePrivateKey'].filter(
    (key) => !settings[key]
  );

  if (missing.length) {
    return {
      skipped: true,
      message: `Google Sheets settings incomplete. Missing: ${missing.join(', ')}.`
    };
  }

  // TODO: Connect the official Google Sheets API client here when credentials are ready.
  // Kept as a placeholder to avoid adding auth complexity before the client's Google setup is confirmed.
  return {
    skipped: true,
    message: 'Google Sheets client is configured as a placeholder. Add googleapis integration when ready.'
  };
}
