// lib/modules/arbox-client.ts
// Arbox Public API v3 client.
// Docs used: https://arboxserver.arboxapp.com/docs/api#/

import type {
  LeadData,
  ArboxCreateLeadPayload,
  ArboxSuccessResponse,
  ArboxErrorResponse,
  ArboxLeadResource,
  ArboxWrappedResponse,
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
    case 'api-key':
      return { [headerName || 'api-key']: token };
    case 'bearer':
      return { Authorization: `Bearer ${token}` };
    case 'custom':
      return { [headerName || 'api-key']: token };
    default:
      return { 'api-key': token };
  }
}

function toOptionalInt(value?: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(String(value).trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function toRequiredInt(value: string, fieldName: string): number {
  const parsed = toOptionalInt(value);
  if (!parsed) {
    throw new Error(`${fieldName} must be a numeric Arbox ID.`);
  }
  return parsed;
}

function yesNo(value?: string): 'yes' | 'no' | undefined {
  if (value === 'yes' || value === 'no') return value;
  return undefined;
}

function buildComment(lead: LeadData): string | undefined {
  const parts = [
    lead.message ? `Message: ${lead.message}` : '',
    lead.source ? `Source: ${lead.source}` : '',
    lead.campaignName ? `Campaign: ${lead.campaignName}` : '',
    lead.formName ? `Form: ${lead.formName}` : '',
    lead.selectedBranch ? `Selected branch: ${lead.selectedBranch}` : '',
  ].filter(Boolean);

  return parts.length ? parts.join('\n') : undefined;
}

async function buildLeadPayload(lead: LeadData, locationId: string): Promise<ArboxCreateLeadPayload> {
  const settings = await getSettings();

  return {
    first_name: lead.firstName || lead.fullName || 'Unknown',
    last_name: lead.lastName || undefined,
    phone: lead.phone,
    email: lead.email || undefined,
    location_id: toRequiredInt(locationId, 'Arbox location_id'),
    source_id: toOptionalInt(settings.arboxDefaultSourceId),
    status_id: toOptionalInt(settings.arboxDefaultStatusId),
    campaign: lead.campaignName || undefined,
    assignee_id: toOptionalInt(settings.arboxDefaultAssigneeId),
    comment: buildComment(lead),
    city: lead.city || undefined,
    allow_sms: yesNo(settings.arboxAllowSms),
    allow_email: yesNo(settings.arboxAllowEmail),
  };
}

function extractData(parsed: unknown): ArboxLeadResource | undefined {
  if (!parsed || typeof parsed !== 'object') return undefined;

  const obj = parsed as ArboxWrappedResponse<ArboxLeadResource> & ArboxLeadResource;

  if (obj.data && typeof obj.data === 'object') {
    return obj.data as ArboxLeadResource;
  }

  return obj as ArboxLeadResource;
}

function extractArboxLeadId(parsed: unknown): string {
  const data = extractData(parsed);
  const id = data?.user_id ?? data?.lead_id ?? data?.id;
  return id === undefined || id === null ? '' : String(id);
}

export async function sendLeadToArbox(lead: LeadData, locationId: string): Promise<ArboxSendResult> {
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

  let payload: ArboxCreateLeadPayload;
  try {
    payload = await buildLeadPayload(lead, locationId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid Arbox lead payload.';
    return { success: false, error: message };
  }

  const url = `${settings.arboxBaseUrl.replace(/\/$/, '')}${settings.arboxEndpoint}`;
  const authHeaders = buildAuthHeader(settings.arboxAuthType, settings.arboxApiKey, settings.arboxHeaderName);

  safeLogger.info('arbox-client', 'Sending lead to Arbox', {
    url,
    authType: settings.arboxAuthType,
    locationId,
  });

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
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
      const arboxLeadId = extractArboxLeadId(parsed);
      safeLogger.info('arbox-client', 'Lead sent successfully', {
        status: res.status,
        arboxLeadId,
      });
      return {
        success: true,
        leadId: arboxLeadId,
        response: data,
        rawResponse: parsed,
      };
    }

    const err = parsed as ArboxErrorResponse;
    safeLogger.error('arbox-client', 'Arbox API returned error', {
      status: res.status,
      error: err?.error,
      message: err?.message,
    });
    return {
      success: false,
      error: err?.message || err?.error || `HTTP ${res.status}`,
      rawResponse: parsed,
    };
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

  const url = `${settings.arboxBaseUrl.replace(/\/$/, '')}/statuses`;
  const authHeaders = buildAuthHeader(settings.arboxAuthType, settings.arboxApiKey, settings.arboxHeaderName);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        ...authHeaders,
      },
      signal: AbortSignal.timeout(10000),
    });

    const rawText = await res.text();

    if (res.ok) {
      return { success: true, message: `Connected to Arbox. GET /statuses returned HTTP ${res.status}.` };
    }

    let detail = '';
    try {
      const parsed = JSON.parse(rawText) as ArboxErrorResponse;
      detail = parsed.message || parsed.error || '';
    } catch {
      detail = rawText.slice(0, 120);
    }

    return { success: false, message: `HTTP ${res.status}. ${detail || 'Check API key and header name.'}` };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return { success: false, message: `Connection failed: ${message}` };
  }
}

export interface ArboxLookupItem {
  id: string;
  name: string;
  raw: unknown;
}

export interface ArboxLookupSection {
  key: string;
  title: string;
  endpoint: string;
  success: boolean;
  status?: number;
  message?: string;
  items: ArboxLookupItem[];
}

const LOOKUP_ENDPOINTS = [
  { key: 'statuses', title: 'Lead Statuses', endpoint: '/statuses' },
  { key: 'sources', title: 'Lead Sources', endpoint: '/sources' },
  { key: 'locations', title: 'Locations / Branches', endpoint: '/locations' },
  { key: 'users', title: 'Users / Team Members', endpoint: '/users' },
  { key: 'lostReasons', title: 'Lost Reasons', endpoint: '/lostReasons' },
  { key: 'membershipTypes', title: 'Membership / Course Types', endpoint: '/membershipTypes' },
];

function unwrapArboxData(parsed: unknown): unknown[] {
  if (!parsed || typeof parsed !== 'object') return [];
  const obj = parsed as { data?: unknown };
  const data = obj.data ?? parsed;

  if (Array.isArray(data)) return data;

  if (data && typeof data === 'object') {
    const dataObj = data as Record<string, unknown>;
    if (Array.isArray(dataObj.data)) return dataObj.data;
    if (Array.isArray(dataObj.items)) return dataObj.items;
    if (Array.isArray(dataObj.membership_types)) return dataObj.membership_types;
    if (Array.isArray(dataObj.memberships)) return dataObj.memberships;
    return Object.values(dataObj).filter(value => value && typeof value === 'object');
  }

  return [];
}

function pickFirstString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return '';
}

function normalizeLookupItem(raw: unknown, key: string): ArboxLookupItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const id = pickFirstString(obj, [
    'id',
    'location_id',
    'user_id',
    'status_id',
    'source_id',
    'lost_reason_id',
    'membership_type_id',
    'membership_id',
    'type_id',
  ]);

  const name = pickFirstString(obj, [
    'name',
    'location_name',
    'first_name',
    'full_name',
    'status_name',
    'source_name',
    'lost_reason_name',
    'membership_type_name',
    'title',
    'email',
    'phone',
  ]);

  const fallbackName = key === 'users'
    ? [obj.first_name, obj.last_name].filter(Boolean).join(' ').trim()
    : '';

  if (!id && !name && !fallbackName) return null;

  return {
    id: id || '-',
    name: name || fallbackName || '-',
    raw,
  };
}

async function fetchArboxJson(url: string, authHeaders: Record<string, string>): Promise<{ ok: boolean; status: number; parsed: unknown; rawText: string }> {
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      ...authHeaders,
    },
    signal: AbortSignal.timeout(15000),
  });

  const rawText = await res.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { raw: rawText };
  }

  return { ok: res.ok, status: res.status, parsed, rawText };
}

export async function fetchArboxLookups(): Promise<{ success: boolean; message: string; sections: ArboxLookupSection[] }> {
  const settings = await getSettings();

  if (!settings.arboxBaseUrl || !settings.arboxApiKey) {
    return { success: false, message: 'Base URL and API key are required.', sections: [] };
  }

  const baseUrl = settings.arboxBaseUrl.replace(/\/$/, '');
  const authHeaders = buildAuthHeader(settings.arboxAuthType, settings.arboxApiKey, settings.arboxHeaderName);
  const sections: ArboxLookupSection[] = [];

  for (const lookup of LOOKUP_ENDPOINTS) {
    const url = `${baseUrl}${lookup.endpoint}`;

    try {
      const result = await fetchArboxJson(url, authHeaders);
      const items = result.ok
        ? unwrapArboxData(result.parsed)
            .map(item => normalizeLookupItem(item, lookup.key))
            .filter((item): item is ArboxLookupItem => Boolean(item))
        : [];

      let message = '';
      if (!result.ok) {
        const parsed = result.parsed as ArboxErrorResponse;
        message = parsed?.message || parsed?.error || `HTTP ${result.status}`;
      }

      sections.push({
        key: lookup.key,
        title: lookup.title,
        endpoint: lookup.endpoint,
        success: result.ok,
        status: result.status,
        message,
        items,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      sections.push({
        key: lookup.key,
        title: lookup.title,
        endpoint: lookup.endpoint,
        success: false,
        message,
        items: [],
      });
    }
  }

  const successful = sections.filter(section => section.success).length;
  return {
    success: successful > 0,
    message: successful > 0
      ? `Fetched ${successful} Arbox lookup section${successful === 1 ? '' : 's'}.`
      : 'Could not fetch Arbox lookup data. Check API key and account permissions.',
    sections,
  };
}

