// lib/modules/sheets-logger.ts
// Google Sheets is optional. If disabled or not configured, leads still process normally.
// A warning event is logged instead of failing the lead.

import type { SheetLogRow } from '@/lib/types';
import { getSettings } from './settings-service';
import { safeLogger } from './safe-logger';

// TODO: Uncomment and configure google-auth-library when real credentials are available.
// import { google } from 'googleapis';

export interface SheetsLogResult {
  success: boolean;
  skipped: boolean;
  message: string;
}

async function getSheetsClient() {
  // TODO: Implement real Google Sheets client when service account credentials are provided.
  // Steps:
  // 1. Create a Google Cloud project
  // 2. Enable Google Sheets API
  // 3. Create a service account and download JSON key
  // 4. Share the target spreadsheet with the service account email
  // 5. Fill in the credentials in /settings

  // const settings = await getSettings();
  // const auth = new google.auth.GoogleAuth({
  //   credentials: {
  //     client_email: settings.googleServiceEmail,
  //     private_key: settings.googlePrivateKey.replace(/\\n/g, '\n'),
  //   },
  //   scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  // });
  // return google.sheets({ version: 'v4', auth });

  throw new Error('Google Sheets client not yet configured. Add credentials in /settings.');
}

export async function logLeadToSheets(row: SheetLogRow): Promise<SheetsLogResult> {
  const settings = await getSettings();

  if (settings.googleSheetsEnabled !== 'true') {
    return { success: true, skipped: true, message: 'Google Sheets logging is disabled.' };
  }

  if (!settings.googleSheetsId || !settings.googleServiceEmail || !settings.googlePrivateKey) {
    safeLogger.warn('sheets-logger', 'Google Sheets enabled but credentials are missing. Skipping.');
    return { success: true, skipped: true, message: 'Google Sheets credentials not configured. Skipping.' };
  }

  try {
    // TODO: Replace placeholder below with real sheets.spreadsheets.values.append call
    // const sheets = await getSheetsClient();
    // await sheets.spreadsheets.values.append({
    //   spreadsheetId: settings.googleSheetsId,
    //   range: `${settings.googleSheetsName || 'Leads'}!A1`,
    //   valueInputOption: 'USER_ENTERED',
    //   requestBody: {
    //     values: [[
    //       row.timestamp,
    //       row.fullName,
    //       row.phone,
    //       row.email,
    //       row.source,
    //       row.campaignName,
    //       row.formName,
    //       row.resolvedBranchId,
    //       row.resolvedBranchName,
    //       row.arboxStatus,
    //       row.arboxLeadId,
    //       row.errorNotes,
    //     ]],
    //   },
    // });

    safeLogger.warn('sheets-logger', 'Google Sheets placeholder active — not writing data.', { row });
    return { success: true, skipped: true, message: 'Google Sheets placeholder: credentials not wired up yet.' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    safeLogger.error('sheets-logger', 'Failed to log to Google Sheets', { message });
    // Important: Sheets failure must NOT fail the lead
    return { success: false, skipped: false, message: `Sheets error (non-blocking): ${message}` };
  }
}

export async function testSheetsConnection(): Promise<{ success: boolean; message: string }> {
  const settings = await getSettings();

  if (!settings.googleSheetsId || !settings.googleServiceEmail || !settings.googlePrivateKey) {
    return { success: false, message: 'Spreadsheet ID, service account email, and private key are required.' };
  }

  // TODO: Replace with real test once getSheetsClient() is implemented
  return {
    success: false,
    message: 'Google Sheets integration is not yet wired up. Add real credentials and uncomment the client in sheets-logger.ts.',
  };
}
