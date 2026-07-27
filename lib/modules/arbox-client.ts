// lib/modules/arbox-client.ts
// Arbox Public API v3 client.

import type {
  LeadData,
  RoutingResult,
  ArboxCreateLeadPayload,
  ArboxSuccessResponse,
  ArboxErrorResponse,
  ArboxLeadResource,
  ArboxWrappedResponse,
} from '@/lib/types';
import { getSettings } from './settings-service';
import { safeLogger } from './safe-logger';

export interface ArboxResolvedDestination {
  locationId: string;
  assigneeId: string;
  sourceId: string;
  statusId: string;
  campaign: string;
  comment: string;
}

export interface ArboxSendResult {
  success: boolean;
  leadId?: string;
  response?: ArboxSuccessResponse;
  error?: string;
  rawResponse?: unknown;
  resolvedDestination?: ArboxResolvedDestination;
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
  if (!parsed) throw new Error(`${fieldName} must be a numeric Arbox ID.`);
  return parsed;
}

function yesNo(value?: string): 'yes' | 'no' | undefined {
  if (value === 'yes' || value === 'no') return value;
  return undefined;
}

const KNOWN_RAW_FIELDS = new Set([
  'name', 'full_name', 'fullName', 'first_name', 'firstName', 'last_name', 'lastName',
  'phone', 'mobile', 'phone_number', 'email', 'email_address', 'city', 'branch',
  'selected_branch', 'selectedBranch', 'message', 'notes', 'campaign', 'campaign_id',
  'campaign_name', 'campaignName', 'form_id', 'form_name', 'formName', 'source',
  'created_time', 'page_id', 'leadgen_id', 'field_data', 'object', 'entry',
]);

const KNOWN_FACEBOOK_FIELDS = new Set([
  'full_name', 'first_name', 'last_name', 'phone_number', 'phone', 'email',
  'city', 'location', 'branch', 'preferred_branch', 'message', 'notes',
]);

function formatUnknownValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim();
  }
  try {
    const encoded = JSON.stringify(value);
    return encoded.length > 500 ? `${encoded.slice(0, 497)}...` : encoded;
  } catch {
    return '';
  }
}

function facebookUnknownFieldLines(rawPayload: Record<string, unknown>): string[] {
  const entries = Array.isArray(rawPayload.entry) ? rawPayload.entry : [];
  const firstEntry = entries[0] as Record<string, unknown> | undefined;
  const changes = Array.isArray(firstEntry?.changes) ? firstEntry.changes : [];
  const firstChange = changes[0] as Record<string, unknown> | undefined;
  const value = firstChange?.value && typeof firstChange.value === 'object'
    ? firstChange.value as Record<string, unknown>
    : {};
  const fieldData = Array.isArray(value.field_data) ? value.field_data : [];

  const customAnswers = fieldData.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const field = item as Record<string, unknown>;
    const name = String(field.name ?? '').trim();
    if (!name || KNOWN_FACEBOOK_FIELDS.has(name)) return [];
    const values = Array.isArray(field.values) ? field.values : [field.values];
    const rendered = values.map(formatUnknownValue).filter(Boolean).join(', ');
    return rendered ? [`${name.replaceAll('_', ' ')}: ${rendered}`] : [];
  });

  const metadata = [
    ['Facebook Ad ID', value.ad_id],
    ['Facebook Ad Group ID', value.ad_group_id],
    ['Facebook Form ID', value.form_id],
    ['Facebook Lead ID', value.leadgen_id],
  ]
    .map(([label, raw]) => [label, formatUnknownValue(raw)] as const)
    .filter(([, rendered]) => Boolean(rendered))
    .map(([label, rendered]) => `${label}: ${rendered}`);

  return [...customAnswers, ...metadata];
}

function buildUnknownFieldLines(lead: LeadData): string[] {
  if (lead.source === 'facebook') {
    return facebookUnknownFieldLines(lead.rawPayload || {}).slice(0, 40);
  }

  return Object.entries(lead.rawPayload || {})
    .filter(([key]) => !KNOWN_RAW_FIELDS.has(key))
    .map(([key, value]) => [key, formatUnknownValue(value)] as const)
    .filter(([, value]) => Boolean(value))
    .slice(0, 40)
    .map(([key, value]) => `${key.replaceAll('_', ' ')}: ${value}`);
}

function buildComment(lead: LeadData, commentOverride: string): string | undefined {
  const parts = [
    commentOverride.trim(),
    lead.message ? `Message: ${lead.message}` : '',
    lead.source ? `Source: ${lead.source}` : '',
    lead.campaignName ? `Campaign: ${lead.campaignName}` : '',
    lead.formName ? `Form: ${lead.formName}` : '',
    lead.selectedBranch ? `Selected branch: ${lead.selectedBranch}` : '',
    ...buildUnknownFieldLines(lead),
  ].filter(Boolean);

  return parts.length ? parts.join('\n') : undefined;
}

async function buildLeadPayload(
  lead: LeadData,
  route: RoutingResult
): Promise<{ payload: ArboxCreateLeadPayload; resolved: ArboxResolvedDestination }> {
  const settings = await getSettings();

  const assigneeId = route.assigneeId || settings.arboxDefaultAssigneeId || '';
  const sourceId = route.sourceId || settings.arboxDefaultSourceId || '';
  const statusId = route.statusId || settings.arboxDefaultStatusId || '';
  const campaign = route.campaignOverride.trim() || lead.campaignName || '';
  const comment = route.commentIsFinal
    ? route.commentOverride.trim()
    : (buildComment(lead, route.commentOverride || '') || '');

  const payload: ArboxCreateLeadPayload = {
    first_name: lead.firstName || lead.fullName || 'Unknown',
    last_name: lead.lastName || undefined,
    phone: lead.phone,
    email: lead.email || undefined,
    location_id: toRequiredInt(route.branchId, 'Arbox location_id'),
    source_id: toOptionalInt(sourceId),
    status_id: toOptionalInt(statusId),
    campaign: campaign || undefined,
    assignee_id: toOptionalInt(assigneeId),
    comment: comment || undefined,
    city: lead.city || undefined,
    allow_sms: yesNo(settings.arboxAllowSms),
    allow_email: yesNo(settings.arboxAllowEmail),
  };

  return {
    payload,
    resolved: {
      locationId: route.branchId,
      assigneeId: payload.assignee_id ? String(payload.assignee_id) : '',
      sourceId: payload.source_id ? String(payload.source_id) : '',
      statusId: payload.status_id ? String(payload.status_id) : '',
      campaign,
      comment,
    },
  };
}

function extractData(parsed: unknown): ArboxLeadResource | undefined {
  if (!parsed || typeof parsed !== 'object') return undefined;
  const obj = parsed as ArboxWrappedResponse<ArboxLeadResource> & ArboxLeadResource;
  if (obj.data && typeof obj.data === 'object') return obj.data as ArboxLeadResource;
  return obj as ArboxLeadResource;
}

function extractArboxLeadId(parsed: unknown): string {
  const data = extractData(parsed);
  const id = data?.user_id ?? data?.lead_id ?? data?.id;
  return id === undefined || id === null ? '' : String(id);
}

export async function sendLeadToArbox(lead: LeadData, route: RoutingResult): Promise<ArboxSendResult> {
  const settings = await getSettings();

  if (!settings.arboxBaseUrl || !settings.arboxApiKey || !settings.arboxEndpoint) {
    safeLogger.error('arbox-client', 'Arbox API settings are incomplete.', {
      hasBaseUrl: !!settings.arboxBaseUrl,
      hasApiKey: !!settings.arboxApiKey,
      hasEndpoint: !!settings.arboxEndpoint,
    });
    return { success: false, error: 'Arbox API settings are incomplete. Please configure them in Settings.' };
  }

  let payload: ArboxCreateLeadPayload;
  let resolvedDestination: ArboxResolvedDestination;
  try {
    ({ payload, resolved: resolvedDestination } = await buildLeadPayload(lead, route));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid Arbox lead payload.';
    return { success: false, error: message };
  }

  const url = `${settings.arboxBaseUrl.replace(/\/$/, '')}${settings.arboxEndpoint}`;
  const authHeaders = buildAuthHeader(settings.arboxAuthType, settings.arboxApiKey, settings.arboxHeaderName);

  safeLogger.info('arbox-client', 'Sending lead to Arbox', {
    url,
    authType: settings.arboxAuthType,
    locationId: resolvedDestination.locationId,
    assigneeId: resolvedDestination.assigneeId,
    sourceId: resolvedDestination.sourceId,
    statusId: resolvedDestination.statusId,
  });

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const rawText = await res.text();
    let parsed: unknown;
    try { parsed = JSON.parse(rawText); } catch { parsed = { raw: rawText }; }

    if (res.ok) {
      const data = parsed as ArboxSuccessResponse;
      const arboxLeadId = extractArboxLeadId(parsed);
      safeLogger.info('arbox-client', 'Lead sent successfully', { status: res.status, arboxLeadId });
      return { success: true, leadId: arboxLeadId, response: data, rawResponse: parsed, resolvedDestination };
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
      resolvedDestination,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown network error';
    safeLogger.error('arbox-client', 'Network error sending to Arbox', { message });
    return { success: false, error: `Network error: ${message}`, resolvedDestination };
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
      headers: { Accept: 'application/json', ...authHeaders },
      signal: AbortSignal.timeout(10000),
    });
    const rawText = await res.text();
    if (res.ok) return { success: true, message: `Connected to Arbox. GET /statuses returned HTTP ${res.status}.` };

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
  locationId?: string;
  active?: string;
  role?: string;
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
  { key: 'lostReasons', title: 'Lost Reasons', endpoint: '/lostReasons' },
  { key: 'membershipTypes', title: 'Membership / Course Types', endpoint: '/membershipTypes' },
] as const;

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
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return '';
}

function normalizeLookupItem(raw: unknown, key: string, fallbackLocationId = ''): ArboxLookupItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const idKeys: Record<string, string[]> = {
    statuses: ['status_id', 'id'],
    sources: ['source_id', 'id'],
    locations: ['location_id', 'id'],
    users: ['user_id', 'id'],
    lostReasons: ['lost_reason_id', 'id'],
    membershipTypes: ['membership_type_id', 'membership_id', 'type_id', 'id'],
  };
  const id = pickFirstString(obj, idKeys[key] || ['id']);

  const fullStaffName = [obj.first_name, obj.last_name].filter(Boolean).map(String).join(' ').trim();
  const name = key === 'users'
    ? fullStaffName || pickFirstString(obj, ['full_name', 'name', 'email', 'phone'])
    : pickFirstString(obj, [
        'name', 'location_name', 'status_name', 'source_name', 'lost_reason_name',
        'membership_type_name', 'title', 'first_name', 'full_name', 'email', 'phone',
      ]);

  if (!id && !name) return null;

  return {
    id: id || '-',
    name: name || '-',
    locationId: fallbackLocationId || pickFirstString(obj, ['location_id']) || undefined,
    active: pickFirstString(obj, ['active']) || undefined,
    role: pickFirstString(obj, ['user_role', 'role']) || undefined,
    raw,
  };
}

async function fetchArboxJson(
  url: string,
  authHeaders: Record<string, string>
): Promise<{ ok: boolean; status: number; parsed: unknown; rawText: string }> {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json', ...authHeaders },
    signal: AbortSignal.timeout(15000),
  });
  const rawText = await res.text();
  let parsed: unknown;
  try { parsed = JSON.parse(rawText); } catch { parsed = { raw: rawText }; }
  return { ok: res.ok, status: res.status, parsed, rawText };
}

async function fetchLookupSection(
  baseUrl: string,
  authHeaders: Record<string, string>,
  lookup: { key: string; title: string; endpoint: string }
): Promise<ArboxLookupSection> {
  try {
    const result = await fetchArboxJson(`${baseUrl}${lookup.endpoint}`, authHeaders);
    const items = result.ok
      ? unwrapArboxData(result.parsed)
          .map(item => normalizeLookupItem(item, lookup.key))
          .filter((item): item is ArboxLookupItem => Boolean(item))
      : [];
    const parsed = result.parsed as ArboxErrorResponse;
    return {
      key: lookup.key,
      title: lookup.title,
      endpoint: lookup.endpoint,
      success: result.ok,
      status: result.status,
      message: result.ok ? '' : (parsed?.message || parsed?.error || `HTTP ${result.status}`),
      items,
    };
  } catch (err) {
    return {
      key: lookup.key,
      title: lookup.title,
      endpoint: lookup.endpoint,
      success: false,
      message: err instanceof Error ? err.message : 'Unknown error',
      items: [],
    };
  }
}

async function fetchStaffSection(
  baseUrl: string,
  authHeaders: Record<string, string>,
  locations: ArboxLookupItem[]
): Promise<ArboxLookupSection> {
  const endpoint = '/users/allStaffMembers';
  const locationIds = locations.map(item => item.id).filter(id => id && id !== '-');
  const requests = locationIds.length
    ? locationIds.map(locationId => ({ locationId, url: `${baseUrl}${endpoint}?location_id=${encodeURIComponent(locationId)}&limit=500` }))
    : [{ locationId: '', url: `${baseUrl}${endpoint}?limit=500` }];

  const items: ArboxLookupItem[] = [];
  const failures: string[] = [];
  let latestStatus = 0;

  for (const request of requests) {
    try {
      const result = await fetchArboxJson(request.url, authHeaders);
      latestStatus = result.status;
      if (!result.ok) {
        const parsed = result.parsed as ArboxErrorResponse;
        failures.push(parsed?.message || parsed?.error || `HTTP ${result.status}`);
        continue;
      }
      for (const raw of unwrapArboxData(result.parsed)) {
        const item = normalizeLookupItem(raw, 'users', request.locationId);
        if (item) items.push(item);
      }
    } catch (err) {
      failures.push(err instanceof Error ? err.message : 'Unknown error');
    }
  }

  const deduped = Array.from(
    new Map(items.map(item => [`${item.id}:${item.locationId || ''}`, item])).values()
  ).sort((a, b) => a.name.localeCompare(b.name));

  return {
    key: 'users',
    title: 'Users / Team Members',
    endpoint,
    success: deduped.length > 0 || failures.length < requests.length,
    status: latestStatus || undefined,
    message: deduped.length > 0 ? '' : failures[0] || 'No staff members returned.',
    items: deduped,
  };
}

export async function fetchArboxLookups(): Promise<{ success: boolean; message: string; sections: ArboxLookupSection[] }> {
  const settings = await getSettings();
  if (!settings.arboxBaseUrl || !settings.arboxApiKey) {
    return { success: false, message: 'Base URL and API key are required.', sections: [] };
  }

  const baseUrl = settings.arboxBaseUrl.replace(/\/$/, '');
  const authHeaders = buildAuthHeader(settings.arboxAuthType, settings.arboxApiKey, settings.arboxHeaderName);

  const statuses = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[0]);
  const sources = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[1]);
  const locations = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[2]);
  const users = await fetchStaffSection(baseUrl, authHeaders, locations.items);
  const lostReasons = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[3]);
  const membershipTypes = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[4]);
  const sections = [statuses, sources, locations, users, lostReasons, membershipTypes];

  const successful = sections.filter(section => section.success).length;
  return {
    success: successful > 0,
    message: successful > 0
      ? `Fetched ${successful} Arbox lookup section${successful === 1 ? '' : 's'}. Staff assignment uses user_id from /users/allStaffMembers.`
      : 'Could not fetch Arbox lookup data. Check API key and account permissions.',
    sections,
  };
}
