export type LeadSource = 'facebook' | 'website' | 'landing_page' | 'manual' | 'other' | 'unknown';

export type LeadStatus = 'pending' | 'sent' | 'failed' | 'duplicate' | 'invalid';

export type RoutingField = 'source' | 'campaign_name' | 'form_name' | 'city' | 'selected_branch';

export type RoutingOperator = 'equals' | 'contains' | 'starts_with' | 'regex';

export interface LeadData {
  fullName?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  source: LeadSource;
  campaignId?: string;
  campaignName?: string;
  formId?: string;
  formName?: string;
  city?: string;
  selectedBranch?: string;
  message?: string;
  rawPayload?: unknown;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ResolvedRoute {
  branchId: string;
  branchName: string;
  arboxBranchId?: string | null;
  ruleId?: string;
  ruleName?: string;
}

export interface ArboxSendResult {
  success: boolean;
  statusCode?: number;
  responseBody?: unknown;
  errorMessage?: string;
}
