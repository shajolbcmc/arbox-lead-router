import type { AppSettings, FacebookWebhookPayload } from '@/lib/types';

export const FACEBOOK_WEBHOOK_PATH = '/api/webhooks/facebook';
const GRAPH_BASE = 'https://graph.facebook.com/v27.0/';
const LEAD_FIELDS = 'id,created_time,form_id,ad_id,field_data';
const ID_PATTERN = /^\d{1,30}$/;

export const FACEBOOK_SETTINGS_KEYS = [
  'facebookVerifyToken', 'facebookAppId', 'facebookAppSecret',
  'facebookAccessToken', 'facebookPageId', 'facebookFormIds',
] as const;

export type FacebookSettings = Pick<AppSettings, (typeof FACEBOOK_SETTINGS_KEYS)[number]>;
export interface FacebookForm { id: string; name: string; status?: string }
export interface FacebookQuestion { key?: string; label?: string; type?: string }
export interface FacebookField { name: string; values: string[] }
export interface FacebookLead {
  id: string;
  created_time: string;
  form_id?: string;
  ad_id?: string;
  campaign_id?: string;
  campaign_name?: string;
  field_data?: FacebookField[];
}

type GraphPage<T> = { data: T[]; paging?: { next?: string; cursors?: { after?: string } } };
type GraphErrorBody = { error?: { code?: number; error_subcode?: number; fbtrace_id?: string } };
type AppSubscription = {
  object: string;
  active: boolean;
  callback_url: string;
  fields?: Array<string | { name: string }>;
};
type PageSubscription = { id: string; subscribed_fields?: string[] };

export class FacebookGraphError extends Error {
  constructor(
    public readonly code?: number,
    public readonly subcode?: number,
    public readonly reference?: string,
  ) {
    super('Meta Graph API request failed');
  }
}

export function graphErrorDetails(error: unknown) {
  if (!(error instanceof FacebookGraphError)) return { message: 'לא ניתן להשלים את הבקשה.' };
  const message = error.code === 190
    ? 'Meta דחתה את האסימון. יש לבדוק אם הוא תקין או שפג תוקפו.'
    : error.code === 10 || error.code === 200
      ? 'Meta דחתה את ההרשאה. יש לבדוק גישה לעמוד, לטפסים וללידים.'
      : 'Meta לא השלימה את הבקשה. בדקו את ההגדרות או נסו שוב.';
  return { message, code: error.code, subcode: error.subcode, reference: error.reference };
}

export function facebookId(value: unknown): string {
  // Preserve leading digits when Meta returns IDs as strings and reject numbers
  // that may already have lost precision during JSON parsing.
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value))) return '';
  const id = String(value);
  return ID_PATTERN.test(id) ? id : '';
}

export function facebookFormIds(value: string): string[] {
  return [...new Set(value.split(',').map(id => id.trim()).filter(Boolean))];
}

async function graphGet<T>(path: string, token: string, query: Record<string, string> = {}): Promise<T> {
  const url = new URL(path, GRAPH_BASE);
  url.search = new URLSearchParams(query).toString();
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new FacebookGraphError();
  }
  const body = await response.json().catch(() => null) as (T & GraphErrorBody) | null;
  if (!response.ok || !body || body.error) {
    const error = body?.error;
    const reference = typeof error?.fbtrace_id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(error.fbtrace_id)
      ? error.fbtrace_id : undefined;
    throw new FacebookGraphError(error?.code, error?.error_subcode, reference);
  }
  return body;
}

function nextCursor<T>(page: GraphPage<T>, current: string): string {
  const next = page.paging?.next ? page.paging.cursors?.after : undefined;
  if (page.paging?.next && (!next || next === current)) throw new FacebookGraphError();
  return next ?? '';
}

async function graphList<T>(path: string, token: string, query: Record<string, string> = {}): Promise<T[]> {
  const items: T[] = [];
  let after = '';
  do {
    const page = await graphGet<GraphPage<T>>(path, token, { limit: '100', ...query, ...(after ? { after } : {}) });
    items.push(...page.data);
    after = nextCursor(page, after);
  } while (after);
  return items;
}

export function readFacebookPage(settings: FacebookSettings) {
  return graphGet<{ id: string; name: string }>(settings.facebookPageId, settings.facebookAccessToken, {
    fields: 'id,name',
  });
}

export function listFacebookForms(settings: FacebookSettings) {
  return graphList<FacebookForm>(`${settings.facebookPageId}/leadgen_forms`, settings.facebookAccessToken, {
    fields: 'id,name,status',
  });
}

export function readFacebookForm(settings: FacebookSettings, formId: string) {
  return graphGet<FacebookForm>(formId, settings.facebookAccessToken, { fields: 'id,name' });
}

export async function readFacebookFormQuestions(settings: FacebookSettings, formId: string) {
  const form = await graphGet<{ id: string; questions?: FacebookQuestion[] }>(formId, settings.facebookAccessToken, {
    fields: 'id,questions',
  });
  return (form.questions ?? []).map(({ key, label, type }) => ({ key, label, type }));
}

export async function readFacebookAppCallback(settings: FacebookSettings) {
  const rows = await graphList<AppSubscription>(
    `${settings.facebookAppId}/subscriptions`,
    `${settings.facebookAppId}|${settings.facebookAppSecret}`,
  );
  return rows.find(row => row.object === 'page' && row.active &&
    row.fields?.some(field => (typeof field === 'string' ? field : field.name) === 'leadgen'))?.callback_url;
}

export async function readFacebookPageSubscription(settings: FacebookSettings) {
  const rows = await graphList<PageSubscription>(
    `${settings.facebookPageId}/subscribed_apps`, settings.facebookAccessToken,
  );
  return rows.some(row => row.id === settings.facebookAppId && row.subscribed_fields?.includes('leadgen'));
}

export async function checkFacebookLeadAccess(settings: FacebookSettings, formId: string) {
  await graphGet<GraphPage<{ id: string }>>(`${formId}/leads`, settings.facebookAccessToken, {
    limit: '1', fields: 'id',
  });
}

async function readLeadFields<T>(path: string, token: string, query: Record<string, string> = {}) {
  try {
    return await graphGet<T>(path, token, { ...query, fields: `${LEAD_FIELDS},campaign_id,campaign_name` });
  } catch (error) {
    if (!(error instanceof FacebookGraphError) || ![10, 100, 200].includes(error.code ?? 0)) throw error;
    return graphGet<T>(path, token, { ...query, fields: LEAD_FIELDS });
  }
}

export function readFacebookLead(settings: FacebookSettings, leadId: string) {
  return readLeadFields<FacebookLead>(leadId, settings.facebookAccessToken);
}

export async function readFacebookLeadPage(
  settings: FacebookSettings, formId: string, from: number, until: number, after: string, preview: boolean,
) {
  const path = `${formId}/leads`;
  const query = {
    limit: '25',
    filtering: JSON.stringify([
      { field: 'time_created', operator: 'GREATER_THAN_OR_EQUAL', value: Math.floor(from / 1000) },
      { field: 'time_created', operator: 'LESS_THAN', value: Math.ceil(until / 1000) },
    ]),
    ...(after ? { after } : {}),
  };
  const page = preview
    ? await graphGet<GraphPage<FacebookLead>>(path, settings.facebookAccessToken, { ...query, fields: 'id,created_time' })
    : await readLeadFields<GraphPage<FacebookLead>>(path, settings.facebookAccessToken, query);
  return {
    leads: page.data.filter(lead => {
      const when = Date.parse(lead.created_time);
      return when >= from && when < until;
    }),
    after: nextCursor(page, after),
  };
}

export function importPayload(
  pageId: string, formId: string, lead: FacebookLead,
): FacebookWebhookPayload {
  return {
    object: 'page',
    entry: [{
      id: pageId,
      time: Date.now(),
      changes: [{
        field: 'leadgen',
        value: {
          page_id: pageId,
          form_id: formId,
          leadgen_id: lead.id,
          ad_id: lead.ad_id,
          campaign_id: lead.campaign_id,
          campaign_name: lead.campaign_name,
          created_time: Date.parse(lead.created_time) / 1000,
          field_data: lead.field_data ?? [],
        },
      }],
    }],
  };
}
