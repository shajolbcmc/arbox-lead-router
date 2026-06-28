import type { LeadData, LeadSource } from '@/types/lead';

function asString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim();
  return text ? text : undefined;
}

function pick(payload: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = asString(payload[key]);
    if (value) return value;
  }
  return undefined;
}

export function normalizeEmail(value: unknown) {
  return asString(value)?.toLowerCase();
}

export function normalizePhone(value: unknown) {
  const text = asString(value);
  if (!text) return undefined;
  const hasPlus = text.startsWith('+');
  const digits = text.replace(/\D/g, '');
  if (!digits) return undefined;
  return hasPlus ? `+${digits}` : digits;
}

function splitName(fullName?: string) {
  if (!fullName) return { firstName: undefined, lastName: undefined };
  const parts = fullName.trim().split(/\s+/);
  return {
    firstName: parts[0],
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : undefined
  };
}

function normalizeCommon(payload: Record<string, unknown>, source: LeadSource): LeadData {
  const fullName = pick(payload, ['fullName', 'full_name', 'name', 'Full Name', 'שם מלא']);
  const firstName = pick(payload, ['firstName', 'first_name', 'First Name']);
  const lastName = pick(payload, ['lastName', 'last_name', 'Last Name']);
  const split = splitName(fullName);

  return {
    fullName: fullName ?? ([firstName, lastName].filter(Boolean).join(' ') || undefined),
    firstName: firstName ?? split.firstName,
    lastName: lastName ?? split.lastName,
    phone: normalizePhone(pick(payload, ['phone', 'phone_number', 'mobile', 'tel', 'Phone', 'Mobile', 'טלפון'])),
    email: normalizeEmail(pick(payload, ['email', 'Email', 'e-mail'])),
    source,
    campaignId: pick(payload, ['campaignId', 'campaign_id', 'campaignId'] ),
    campaignName: pick(payload, ['campaignName', 'campaign_name', 'utm_campaign', 'Campaign Name']),
    formId: pick(payload, ['formId', 'form_id', 'formId']),
    formName: pick(payload, ['formName', 'form_name', 'Form Name']),
    city: pick(payload, ['city', 'City', 'location', 'Location', 'עיר']),
    selectedBranch: pick(payload, ['selectedBranch', 'selected_branch', 'branch', 'Branch', 'studio', 'location_branch']),
    message: pick(payload, ['message', 'notes', 'note', 'comments', 'Message']),
    rawPayload: payload
  };
}

function findFacebookFieldData(payload: Record<string, unknown>): Array<{ name?: string; values?: string[]; value?: string }> {
  const direct = payload.field_data;
  if (Array.isArray(direct)) return direct as Array<{ name?: string; values?: string[]; value?: string }>;

  const leadgen = payload.leadgen;
  if (leadgen && typeof leadgen === 'object' && Array.isArray((leadgen as Record<string, unknown>).field_data)) {
    return (leadgen as Record<string, unknown>).field_data as Array<{ name?: string; values?: string[]; value?: string }>;
  }

  // Meta's webhook often sends entry[].changes[].value with leadgen_id/form_id only.
  // TODO: With a real Meta access token, fetch lead details from Graph API using leadgen_id.
  const entry = payload.entry;
  if (Array.isArray(entry)) {
    for (const entryItem of entry) {
      const changes = (entryItem as Record<string, unknown>).changes;
      if (!Array.isArray(changes)) continue;
      for (const change of changes) {
        const value = (change as Record<string, unknown>).value as Record<string, unknown> | undefined;
        if (value && Array.isArray(value.field_data)) {
          return value.field_data as Array<{ name?: string; values?: string[]; value?: string }>;
        }
      }
    }
  }

  return [];
}

function flattenFacebookPayload(payload: Record<string, unknown>) {
  const flat: Record<string, unknown> = { ...payload };
  const fieldData = findFacebookFieldData(payload);

  for (const field of fieldData) {
    if (!field.name) continue;
    flat[field.name] = field.values?.[0] ?? field.value ?? '';
  }

  const entry = payload.entry;
  if (Array.isArray(entry)) {
    const firstChange = ((entry[0] as Record<string, unknown>)?.changes as unknown[])?.[0] as Record<string, unknown> | undefined;
    const value = firstChange?.value as Record<string, unknown> | undefined;
    if (value) {
      flat.form_id = value.form_id ?? flat.form_id;
      flat.leadgen_id = value.leadgen_id ?? flat.leadgen_id;
      flat.page_id = value.page_id ?? flat.page_id;
    }
  }

  return flat;
}

export function normalizeFacebookLead(payload: unknown): LeadData {
  const record = typeof payload === 'object' && payload ? (payload as Record<string, unknown>) : {};
  const flat = flattenFacebookPayload(record);
  return {
    ...normalizeCommon(flat, 'facebook'),
    formId: asString(flat.form_id) ?? asString(flat.formId),
    campaignId: asString(flat.campaign_id) ?? asString(flat.campaignId),
    rawPayload: payload
  };
}

export function normalizeWebsiteLead(payload: unknown): LeadData {
  const record = typeof payload === 'object' && payload ? (payload as Record<string, unknown>) : {};
  return normalizeCommon(record, 'website');
}

export function normalizeManualLead(payload: unknown): LeadData {
  const record = typeof payload === 'object' && payload ? (payload as Record<string, unknown>) : {};
  return normalizeCommon(record, 'manual');
}

export function normalizeLead(payload: unknown, source: LeadSource): LeadData {
  if (source === 'facebook') return normalizeFacebookLead(payload);
  if (source === 'website') return normalizeWebsiteLead(payload);
  if (source === 'manual') return normalizeManualLead(payload);
  const record = typeof payload === 'object' && payload ? (payload as Record<string, unknown>) : {};
  return normalizeCommon(record, source);
}
