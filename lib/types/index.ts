// lib/types/index.ts

export type LeadSource = 'facebook' | 'website' | 'landing_page' | 'manual' | 'unknown';
export type LeadStatus = 'pending' | 'sent' | 'failed' | 'duplicate' | 'invalid';

export interface LeadData {
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  source: LeadSource;
  campaignId: string;
  campaignName: string;
  formId: string;
  formName: string;
  city: string;
  selectedBranch: string;
  courseId?: string;
  courseName?: string;
  resolvedArboxAccountId?: string;
  resolvedArboxAccountName?: string;
  resolvedBranchId: string;
  resolvedBranchName: string;
  resolvedAssigneeId?: string;
  resolvedAssigneeName?: string;
  resolvedSourceId?: string;
  resolvedSourceName?: string;
  resolvedStatusId?: string;
  resolvedStatusName?: string;
  routingRuleName?: string;
  resolvedCampaign?: string;
  resolvedComment?: string;
  message: string;
  rawPayload: Record<string, unknown>;
  status: LeadStatus;
  createdAt: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface DuplicateResult {
  isDuplicate: boolean;
  existingLeadId?: string;
}

export interface ManualDestinationSelection {
  arboxAccountId: string;
  branchId: string;
  assigneeId: string;
  sourceId: string;
  statusId: string;
}

export interface CourseResolution {
  courseId: string | null;
  courseName: string;
  mappingId?: string;
}

export interface RoutingResult {
  matched: boolean;
  arboxAccountId: string;
  arboxAccountName: string;
  branchId: string;
  branchName: string;
  assigneeId: string;
  assigneeName: string;
  sourceId: string;
  sourceName: string;
  statusId: string;
  statusName: string;
  campaignOverride: string;
  commentOverride: string;
  commentIsFinal?: boolean;
  ruleName?: string;
}

// Arbox API types
// Based on Arbox Public API v3 CreateLeadRequest.

export interface ArboxCreateLeadPayload {
  first_name: string;
  last_name?: string;
  email?: string;
  phone: string;
  location_id: number;
  source_id?: number;
  status_id?: number;
  campaign?: string;
  assignee_id?: number;
  comment?: string;
  city?: string;
  allow_sms?: 'yes' | 'no';
  allow_email?: 'yes' | 'no';
  customFields?: Array<Record<string, string>>;
}

export interface ArboxWrappedResponse<T = unknown> {
  statusCode?: number;
  data?: T;
  extra?: unknown;
  message?: string;
  [key: string]: unknown;
}

export interface ArboxLeadResource {
  user_id?: number | string;
  lead_id?: number | string;
  id?: number | string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  location_id?: number;
  [key: string]: unknown;
}

export type ArboxSuccessResponse = ArboxWrappedResponse<ArboxLeadResource> & ArboxLeadResource;

export interface ArboxErrorResponse {
  error?: string;
  message?: string;
  code?: number;
  statusCode?: number;
  data?: unknown;
  [key: string]: unknown;
}

export interface ArboxAccountConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  authType: string;
  headerName: string;
  endpoint: string;
  defaultSourceId: string;
  defaultStatusId: string;
  defaultAssigneeId: string;
  allowSms: string;
  allowEmail: string;
  isActive: boolean;
  isDefault: boolean;
}

export interface ArboxClientConfig {
  baseUrl: string;
  authType: 'bearer' | 'api-key' | 'custom';
  token: string;
  headerName: string;
  endpoint: string;
}

// Routing rule types
export type RoutingField = 'source' | 'campaign_name' | 'form_name' | 'city' | 'selected_branch';
export type RoutingOperator = 'equals' | 'contains' | 'starts_with' | 'regex';

export interface RoutingRuleConfig {
  id: string;
  name: string;
  priority: number;
  field: RoutingField;
  operator: RoutingOperator;
  value: string;
  arboxAccountId: string;
  arboxAccountName?: string;
  branchId: string;
  branchName?: string;
  assigneeId: string;
  assigneeName: string;
  sourceId: string;
  sourceName: string;
  statusId: string;
  statusName: string;
  campaignOverride: string;
  commentOverride: string;
  isActive: boolean;
}

// Settings types
export interface AppSettings {
  appLanguage: 'en' | 'he';
  arboxBaseUrl: string;
  arboxApiKey: string;
  arboxAuthType: string;
  arboxHeaderName: string;
  arboxEndpoint: string;
  arboxDefaultSourceId: string;
  arboxDefaultStatusId: string;
  arboxDefaultAssigneeId: string;
  arboxAllowSms: string;
  arboxAllowEmail: string;
  facebookVerifyToken: string;
  facebookAppId: string;
  facebookAccessToken: string;
  facebookAppSecret: string;
  facebookPageId: string;
  facebookFormIds: string;
  googleSheetsEnabled: string;
  googleSheetsId: string;
  googleSheetsName: string;
  googleServiceEmail: string;
  googlePrivateKey: string;
  webhookSecret: string;
  smtpEnabled: string;
  smtpHost: string;
  smtpPort: string;
  smtpSecure: string;
  smtpUsername: string;
  smtpPassword: string;
  smtpFromName: string;
  smtpFromEmail: string;
  smtpRecipients: string;
}

// Facebook webhook types
export interface FacebookWebhookPayload {
  object: 'page';
  entry: Array<{
    id: string;
    time: number;
    changes: Array<{
      value: {
        form_id: string;
        leadgen_id: string;
        page_id: string;
        ad_id?: string;
        campaign_id?: string;
        campaign_name?: string;
        ad_group_id?: string;
        created_time: number;
        field_data: Array<{
          name: string;
          values: string[];
        }>;
      };
      field: string;
    }>;
  }>;
}

// Website form webhook types
export interface WebsiteFormPayload {
  name?: string;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  email?: string;
  city?: string;
  branch?: string;
  selected_branch?: string;
  message?: string;
  campaign?: string;
  campaign_name?: string;
  form_name?: string;
  source?: string;
  [key: string]: unknown;
}

// Google Sheets log row
export interface SheetLogRow {
  timestamp: string;
  fullName: string;
  phone: string;
  email: string;
  source: string;
  campaignName: string;
  formName: string;
  resolvedArboxAccountId?: string;
  resolvedArboxAccountName?: string;
  resolvedBranchId: string;
  resolvedBranchName: string;
  arboxStatus: string;
  arboxLeadId: string;
  errorNotes: string;
}

// API response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  total: number;
  page: number;
  limit: number;
}
