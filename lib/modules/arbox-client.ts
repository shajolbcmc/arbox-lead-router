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
  ArboxAccountConfig,
} from '@/lib/types';
import { getActiveArboxAccount, getArboxAccount, getDefaultArboxAccount } from './arbox-account-service';
import { safeLogger } from './safe-logger';

export interface ArboxResolvedDestination {
  arboxAccountId: string;
  arboxAccountName: string;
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
  if (!parsed) throw new Error(`${fieldName} חייב להיות מזהה מספרי של Arbox.`);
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
  'arboxAccountId', 'branchId', 'assigneeId', 'sourceId', 'statusId',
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
    ['מזהה מודעת Facebook', value.ad_id],
    ['מזהה קבוצת מודעות Facebook', value.ad_group_id],
    ['מזהה טופס Facebook', value.form_id],
    ['מזהה ליד Facebook', value.leadgen_id],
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
    lead.message ? `הודעה: ${lead.message}` : '',
    lead.source ? `מקור: ${lead.source}` : '',
    lead.campaignName ? `קמפיין: ${lead.campaignName}` : '',
    lead.formName ? `טופס: ${lead.formName}` : '',
    lead.selectedBranch ? `סניף שנבחר: ${lead.selectedBranch}` : '',
    ...buildUnknownFieldLines(lead),
  ].filter(Boolean);

  return parts.length ? parts.join('\n') : undefined;
}

function buildLeadPayload(
  lead: LeadData,
  route: RoutingResult,
  account: ArboxAccountConfig
): { payload: ArboxCreateLeadPayload; resolved: ArboxResolvedDestination } {
  const assigneeId = route.assigneeId || account.defaultAssigneeId || '';
  const sourceId = route.sourceId || account.defaultSourceId || '';
  const statusId = route.statusId || account.defaultStatusId || '';
  const campaign = route.campaignOverride.trim() || lead.campaignName || '';
  const comment = route.commentIsFinal
    ? route.commentOverride.trim()
    : (buildComment(lead, route.commentOverride || '') || '');

  const payload: ArboxCreateLeadPayload = {
    first_name: lead.firstName || lead.fullName || 'לא ידוע',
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
    allow_sms: yesNo(account.allowSms),
    allow_email: yesNo(account.allowEmail),
  };

  return {
    payload,
    resolved: {
      arboxAccountId: account.id,
      arboxAccountName: account.name,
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
  const account = route.arboxAccountId
    ? await getActiveArboxAccount(route.arboxAccountId)
    : await getDefaultArboxAccount();

  if (!account) {
    safeLogger.error('arbox-client', 'No active Arbox account is available.', {
      requestedAccountId: route.arboxAccountId,
    });
    return { success: false, error: 'לא נמצא חשבון Arbox פעיל עבור יעד הניתוב.' };
  }

  if (!account.baseUrl || !account.apiKey || !account.endpoint) {
    safeLogger.error('arbox-client', 'Arbox account API settings are incomplete.', {
      accountId: account.id,
      accountName: account.name,
      hasBaseUrl: !!account.baseUrl,
      hasApiKey: !!account.apiKey,
      hasEndpoint: !!account.endpoint,
    });
    return { success: false, error: `הגדרות ה־API של חשבון Arbox "${account.name}" אינן מלאות.` };
  }

  let payload: ArboxCreateLeadPayload;
  let resolvedDestination: ArboxResolvedDestination;
  try {
    ({ payload, resolved: resolvedDestination } = buildLeadPayload(lead, route, account));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'נתוני הליד שנשלחו ל־Arbox אינם תקינים.';
    return { success: false, error: message };
  }

  const url = `${account.baseUrl.replace(/\/$/, '')}${account.endpoint}`;
  const authHeaders = buildAuthHeader(account.authType, account.apiKey, account.headerName);

  safeLogger.info('arbox-client', 'Sending lead to Arbox', {
    url,
    accountId: account.id,
    accountName: account.name,
    authType: account.authType,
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
    const message = err instanceof Error ? err.message : 'שגיאת רשת לא ידועה';
    safeLogger.error('arbox-client', 'Network error sending to Arbox', { message });
    return { success: false, error: `שגיאת רשת: ${message}`, resolvedDestination };
  }
}

export async function testArboxConnection(accountId?: string): Promise<{ success: boolean; message: string }> {
  const account = accountId ? await getArboxAccountForLookup(accountId) : await getDefaultArboxAccount();
  if (!account) {
    return { success: false, message: 'חשבון Arbox לא נמצא או אינו פעיל.' };
  }
  if (!account.baseUrl || !account.apiKey) {
    return { success: false, message: 'נדרשים Base URL ומפתח API.' };
  }

  const url = `${account.baseUrl.replace(/\/$/, '')}/statuses`;
  const authHeaders = buildAuthHeader(account.authType, account.apiKey, account.headerName);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', ...authHeaders },
      signal: AbortSignal.timeout(10000),
    });
    const rawText = await res.text();
    if (res.ok) return { success: true, message: `החיבור לחשבון "${account.name}" הצליח. GET /statuses החזיר HTTP ${res.status}.` };

    let detail = '';
    try {
      const parsed = JSON.parse(rawText) as ArboxErrorResponse;
      detail = parsed.message || parsed.error || '';
    } catch {
      detail = rawText.slice(0, 120);
    }
    return { success: false, message: `HTTP ${res.status}. ${detail || 'יש לבדוק את מפתח ה־API ואת שם הכותרת.'}` };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'שגיאה לא ידועה';
    return { success: false, message: `בדיקת החיבור נכשלה: ${message}` };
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
  { key: 'statuses', title: 'סטטוסים של לידים', endpoint: '/statuses' },
  { key: 'sources', title: 'מקורות לידים', endpoint: '/sources' },
  { key: 'locations', title: 'מיקומים / סניפים', endpoint: '/locations' },
  { key: 'lostReasons', title: 'סיבות לאובדן ליד', endpoint: '/lostReasons' },
  { key: 'membershipTypes', title: 'סוגי מנוי / קורס', endpoint: '/membershipTypes' },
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
      message: err instanceof Error ? err.message : 'שגיאה לא ידועה',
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
      failures.push(err instanceof Error ? err.message : 'שגיאה לא ידועה');
    }
  }

  const deduped = Array.from(
    new Map(items.map(item => [`${item.id}:${item.locationId || ''}`, item])).values()
  ).sort((a, b) => a.name.localeCompare(b.name));

  return {
    key: 'users',
    title: 'משתמשים / אנשי צוות',
    endpoint,
    success: deduped.length > 0 || failures.length < requests.length,
    status: latestStatus || undefined,
    message: deduped.length > 0 ? '' : failures[0] || 'לא הוחזרו אנשי צוות.',
    items: deduped,
  };
}

async function getArboxAccountForLookup(accountId: string): Promise<ArboxAccountConfig | null> {
  return getArboxAccount(accountId);
}

interface ArboxLookupResult {
  success: boolean;
  message: string;
  accountId?: string;
  accountName?: string;
  sections: ArboxLookupSection[];
}

async function fetchDestinationSections(account: ArboxAccountConfig): Promise<ArboxLookupSection[]> {
  const baseUrl = account.baseUrl.replace(/\/$/, '');
  const authHeaders = buildAuthHeader(account.authType, account.apiKey, account.headerName);
  const statuses = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[0]);
  const sources = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[1]);
  const locations = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[2]);
  const users = await fetchStaffSection(baseUrl, authHeaders, locations.items);
  return [statuses, sources, locations, users];
}

function buildLookupResult(account: ArboxAccountConfig, sections: ArboxLookupSection[]): ArboxLookupResult {
  const successful = sections.filter(section => section.success).length;
  return {
    success: successful > 0,
    accountId: account.id,
    accountName: account.name,
    message: successful > 0
      ? `נטענו ${successful} קבוצות נתונים מחשבון "${account.name}". שיוך איש צוות משתמש ב־user_id שמוחזר מ־/users/allStaffMembers.`
      : `לא ניתן היה לטעון נתוני Arbox מחשבון "${account.name}". יש לבדוק את מפתח ה־API ואת הרשאות החשבון.`,
    sections,
  };
}

export async function fetchArboxDestinationLookups(accountId: string): Promise<ArboxLookupResult> {
  const account = await getActiveArboxAccount(accountId);
  if (!account) {
    return { success: false, message: 'חשבון Arbox לא נמצא או אינו פעיל.', sections: [] };
  }
  if (!account.baseUrl || !account.apiKey) {
    return {
      success: false,
      message: 'נדרשים Base URL ומפתח API.',
      accountId: account.id,
      accountName: account.name,
      sections: [],
    };
  }

  const sections = await fetchDestinationSections(account);
  return buildLookupResult(account, sections);
}

export async function fetchArboxLookups(accountId?: string): Promise<ArboxLookupResult> {
  const account = accountId ? await getArboxAccountForLookup(accountId) : await getDefaultArboxAccount();
  if (!account) {
    return { success: false, message: 'חשבון Arbox לא נמצא או אינו פעיל.', sections: [] };
  }
  if (!account.baseUrl || !account.apiKey) {
    return {
      success: false,
      message: 'נדרשים Base URL ומפתח API.',
      accountId: account.id,
      accountName: account.name,
      sections: [],
    };
  }

  const destinationSections = await fetchDestinationSections(account);
  const baseUrl = account.baseUrl.replace(/\/$/, '');
  const authHeaders = buildAuthHeader(account.authType, account.apiKey, account.headerName);
  const lostReasons = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[3]);
  const membershipTypes = await fetchLookupSection(baseUrl, authHeaders, LOOKUP_ENDPOINTS[4]);

  return buildLookupResult(account, [...destinationSections, lostReasons, membershipTypes]);
}
