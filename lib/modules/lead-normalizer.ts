// lib/modules/lead-normalizer.ts
import type { LeadData, LeadSource, FacebookWebhookPayload, WebsiteFormPayload } from '@/lib/types';

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  const firstName = parts[0];
  const lastName = parts.slice(1).join(' ');
  return { firstName, lastName };
}

function normalizePhone(phone: string): string {
  // Strip all non-digit characters, keep leading +
  return phone.trim().replace(/[^\d+]/g, '');
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function buildBase(source: LeadSource): Omit<LeadData, 'fullName' | 'firstName' | 'lastName' | 'phone' | 'email' | 'rawPayload'> {
  return {
    source,
    campaignId: '',
    campaignName: '',
    formId: '',
    formName: '',
    city: '',
    selectedBranch: '',
    courseId: '',
    courseName: '',
    resolvedBranchId: '',
    resolvedBranchName: '',
    message: '',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

export function normalizeFacebookPayload(payload: FacebookWebhookPayload): LeadData {
  const change = payload.entry?.[0]?.changes?.[0]?.value;
  const fields = change?.field_data ?? [];

  const get = (name: string) =>
    fields.find(f => f.name === name)?.values?.[0] ?? '';

  // Facebook field names vary by form — these are the most common defaults
  const fullName = get('full_name') || `${get('first_name')} ${get('last_name')}`.trim();
  const { firstName, lastName } = splitName(fullName);
  const phone = normalizePhone(get('phone_number') || get('phone') || get('whatsapp_number') || get('work_phone_number') || '');
  const email = normalizeEmail(get('email') || get('work_email') || '');
  const submitted = change?.created_time ? new Date(change.created_time * 1000) : null;

  return {
    ...buildBase('facebook'),
    fullName,
    firstName,
    lastName,
    phone,
    email,
    campaignId: String(change?.campaign_id ?? change?.ad_group_id ?? ''),
    campaignName: stringValue(change?.campaign_name),
    formId: String(change?.form_id ?? ''),
    formName: '',
    city: get('city') || get('location') || '',
    selectedBranch: get('branch') || get('preferred_branch') || '',
    message: get('message') || get('notes') || '',
    createdAt: submitted && Number.isFinite(submitted.getTime()) ? submitted.toISOString() : new Date().toISOString(),
    rawPayload: payload as unknown as Record<string, unknown>,
  };
}

export function normalizeWebsitePayload(payload: WebsiteFormPayload): LeadData {
  const fullName =
    payload.full_name ||
    payload.name ||
    `${payload.first_name ?? ''} ${payload.last_name ?? ''}`.trim();
  const { firstName, lastName } = splitName(fullName);
  const phone = normalizePhone(payload.phone ?? '');
  const email = normalizeEmail(payload.email ?? '');

  return {
    ...buildBase('website'),
    fullName,
    firstName,
    lastName,
    phone,
    email,
    campaignId: '',
    campaignName: payload.campaign_name || payload.campaign || '',
    formId: '',
    formName: payload.form_name || '',
    city: payload.city || '',
    selectedBranch: payload.selected_branch || payload.branch || '',
    message: payload.message || '',
    rawPayload: payload as unknown as Record<string, unknown>,
  };
}

export function normalizeManualPayload(payload: Record<string, unknown>): LeadData {
  const fullName = stringValue(payload.fullName)
    || `${stringValue(payload.firstName)} ${stringValue(payload.lastName)}`.trim();
  const { firstName, lastName } = splitName(fullName);
  const phone = normalizePhone(stringValue(payload.phone));
  const email = normalizeEmail(stringValue(payload.email));
  const source = stringValue(payload.source) as LeadSource;

  return {
    ...buildBase('manual'),
    fullName,
    firstName,
    lastName,
    phone,
    email,
    campaignId: stringValue(payload.campaignId),
    campaignName: stringValue(payload.campaignName),
    formId: '',
    formName: stringValue(payload.formName),
    city: stringValue(payload.city),
    selectedBranch: stringValue(payload.selectedBranch),
    courseId: stringValue(payload.courseId),
    courseName: '',
    message: stringValue(payload.message),
    source: source || 'manual',
    rawPayload: payload,
  };
}
