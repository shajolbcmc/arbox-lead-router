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
  resolvedBranchId: string;
  resolvedBranchName: string;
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

export interface RoutingResult {
  matched: boolean;
  branchId: string;
  branchName: string;
  ruleName?: string;
}

// Arbox API types
// TODO: Fill these from real Arbox API documentation when available

export interface ArboxCreateLeadPayload {
  // TODO: Confirm exact field names with Arbox API docs
  first_name: string;        // UNKNOWN - might be: firstName, fname
  last_name: string;         // UNKNOWN - might be: lastName, lname
  phone: string;             // UNKNOWN - might be: phone_number, mobile
  email: string;             // UNKNOWN - might be: email_address
  branch_id: string;         // UNKNOWN - might be: location_id, account_id, club_id
  source?: string;           // UNKNOWN - optional, may not exist in Arbox
  campaign?: string;         // UNKNOWN - optional, may not exist in Arbox
  notes?: string;            // UNKNOWN - optional free text
  // TODO: Add additional Arbox-specific fields here after receiving API docs
}

export interface ArboxSuccessResponse {
  // TODO: Confirm exact response shape from Arbox API docs
  id?: string | number;      // UNKNOWN - lead/prospect ID
  status?: string;           // UNKNOWN - might be: "created", "ok", "success"
  message?: string;          // UNKNOWN - optional confirmation
  [key: string]: unknown;
}

export interface ArboxErrorResponse {
  // TODO: Confirm exact error shape from Arbox API docs
  error?: string;
  message?: string;
  code?: number;
  [key: string]: unknown;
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
  branchId: string;
  branchName?: string;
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
  facebookVerifyToken: string;
  facebookAppSecret: string;
  facebookPageId: string;
  facebookFormIds: string;
  googleSheetsEnabled: string;
  googleSheetsId: string;
  googleSheetsName: string;
  googleServiceEmail: string;
  googlePrivateKey: string;
  webhookSecret: string;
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
