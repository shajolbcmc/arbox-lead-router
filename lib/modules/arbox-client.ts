// lib/modules/arbox-client.ts
// TODO: Fill exact field names after receiving Arbox API documentation.
// All field names marked UNKNOWN must be confirmed with the client.

import type {
  LeadData,
  ArboxCreateLeadPayload,
  ArboxSuccessResponse,
  ArboxErrorResponse,
} from '@/lib/types';
import { getSettings } from './settings-service';
import { safeLogger } from './safe-logger';

export interface ArboxSendResult {
  success: boolean;
  leadId?: string;
  response?: ArboxSuccessResponse;
  error?: string;
  rawResponse?: unknown;
}

function buildAuthHeader(authType: string, token: string, headerName: string): Record<string, string> {
  if (!token) return {};

  switch (authType) {
    case 'bearer':
      return { Authorization: `Bearer ${token}` };
    case 'api-key':
      return { [headerName || 'x-api-key']: token };
    case 'custom':
      return { [headerName]: token };
    default:
      return { Authorization: `Bearer ${token}` };
  }
}

function buildLeadPayload(lead: LeadData, branchId: string): ArboxCreateLeadPayload {
  // TODO: Replace all field names below with exact names from Arbox API documentation.
  // These are best-guess names only — confirm with client before going live.
  return {
    first_name: lead.firstName,    // UNKNOWN - confirm field name
    last_name: lead.lastName,      // UNKNOWN - confirm field name
    phone: lead.phone,             // UNKNOWN - might be: phone_number, mobile
    email: lead.email,             // UNKNOWN - might be: email_address
    branch_id: branchId,           // UNKNOWN - might be: location_id, account_id, club_id
    source: lead.source,           // UNKNOWN - may not exist in Arbox
    campaign: lead.campaignName,   // UNKNOWN - may not exist in Arbox
    notes: lead.message || undefined, // UNKNOWN - may not exist in Arbox
    // TODO: Add any additional required Arbox fields here
  };
}

export async function sendLeadToArbox(lead: LeadData, branchId: string): Promise<ArboxSendResult> {
  const settings = await getSettings();

  if (!settings.arboxBaseUrl || !settings.arboxApiKey || !settings.arboxEndpoint) {
    safeLogger.error('arbox-client', 'Arbox API settings are incomplete.', {
      hasBaseUrl: !!settings.arboxBaseUrl,
      hasApiKey: !!settings.arboxApiKey,
      hasEndpoint: !!settings.arboxEndpoint,
    });
    return {
      success: false,
      error: 'Arbox API settings are incomplete. Please configure them in Settings.',
    };
  }

  const url = `${settings.arboxBaseUrl.replace(/\/$/, '')}${settings.arboxEndpoint}`;
  const authHeaders = buildAuthHeader(settings.arboxAuthType, settings.arboxApiKey, settings.arboxHeaderName);
  const payload = buildLeadPayload(lead, branchId);

  safeLogger.info('arbox-client', 'Sending lead to Arbox', {
    url,
    authType: settings.arboxAuthType,
    branchId,
  });

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(payload),
    });

    const rawText = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { raw: rawText };
    }

    if (res.ok) {
      const data = parsed as ArboxSuccessResponse;
      safeLogger.info('arbox-client', 'Lead sent successfully', {
        status: res.status,
        arboxId: data?.id,
      });
      return {
        success: true,
        leadId: String(data?.id ?? ''),
        response: data,
        rawResponse: parsed,
      };
    } else {
      const err = parsed as ArboxErrorResponse;
      safeLogger.error('arbox-client', 'Arbox API returned error', {
        status: res.status,
        error: err?.error,
        message: err?.message,
      });
      return {
        success: false,
        error: err?.message || `HTTP ${res.status}`,
        rawResponse: parsed,
      };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown network error';
    safeLogger.error('arbox-client', 'Network error sending to Arbox', { message });
    return {
      success: false,
      error: `Network error: ${message}`,
    };
  }
}

export async function testArboxConnection(): Promise<{ success: boolean; message: string }> {
  const settings = await getSettings();

  if (!settings.arboxBaseUrl || !settings.arboxApiKey) {
    return { success: false, message: 'Base URL and API key are required.' };
  }

  const url = `${settings.arboxBaseUrl.replace(/\/$/, '')}/health`;
  const authHeaders = buildAuthHeader(settings.arboxAuthType, settings.arboxApiKey, settings.arboxHeaderName);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { ...authHeaders },
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      return { success: true, message: `Connected. HTTP ${res.status}` };
    }
    return { success: false, message: `HTTP ${res.status} - check credentials.` };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return { success: false, message: `Connection failed: ${message}` };
  }
}
