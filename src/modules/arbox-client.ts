import { getRawSettingsMap } from '@/modules/settings-service';
import type { ArboxSendResult, LeadData } from '@/types/lead';

function joinUrl(baseUrl: string, endpoint: string) {
  return `${baseUrl.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
}

function buildHeaders(settings: Record<string, string>) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  const authType = settings.arboxAuthType || 'Bearer Token';
  const token = settings.arboxApiKey;
  const headerName = settings.arboxApiKeyHeaderName || 'Authorization';

  if (token) {
    if (authType === 'Bearer Token') {
      headers.Authorization = `Bearer ${token}`;
    } else if (authType === 'API Key Header') {
      headers[headerName] = token;
    } else if (authType === 'Custom Header') {
      headers[headerName] = token;
    }
  }

  return headers;
}

export function buildArboxLeadPayload(args: { lead: LeadData; arboxBranchId?: string | null }) {
  const { lead, arboxBranchId } = args;

  return {
    // TODO: Replace this generic payload with exact Arbox lead/prospect fields after official docs are provided.
    fullName: lead.fullName,
    firstName: lead.firstName,
    lastName: lead.lastName,
    phone: lead.phone,
    email: lead.email,
    source: lead.source,
    campaignName: lead.campaignName,
    formName: lead.formName,
    city: lead.city,
    message: lead.message,
    branchId: arboxBranchId
  };
}

export async function sendLeadToArbox(args: {
  lead: LeadData;
  arboxBranchId?: string | null;
}): Promise<ArboxSendResult> {
  const settings = await getRawSettingsMap();
  const required = ['arboxApiBaseUrl', 'arboxApiKey', 'arboxLeadCreateEndpoint'];
  const missing = required.filter((key) => !settings[key]);

  if (missing.length) {
    return {
      success: false,
      errorMessage: `Arbox API settings are incomplete. Missing: ${missing.join(', ')}.`
    };
  }

  const url = joinUrl(settings.arboxApiBaseUrl, settings.arboxLeadCreateEndpoint);
  const payload = buildArboxLeadPayload(args);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: buildHeaders(settings),
      body: JSON.stringify(payload)
    });

    const contentType = response.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json') ? await response.json() : await response.text();

    return {
      success: response.ok,
      statusCode: response.status,
      responseBody: body,
      errorMessage: response.ok ? undefined : `Arbox API returned ${response.status}.`
    };
  } catch (error) {
    return {
      success: false,
      errorMessage: error instanceof Error ? error.message : 'Unknown Arbox API error.'
    };
  }
}

export async function testArboxConnection() {
  const settings = await getRawSettingsMap();
  if (!settings.arboxApiBaseUrl) {
    return { success: false, message: 'Arbox API Base URL is missing.' };
  }

  try {
    const response = await fetch(settings.arboxApiBaseUrl, {
      method: 'GET',
      headers: buildHeaders(settings)
    });

    return {
      success: response.status < 500,
      statusCode: response.status,
      message: `Connection test completed with HTTP ${response.status}.`
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Unknown connection error.'
    };
  }
}
