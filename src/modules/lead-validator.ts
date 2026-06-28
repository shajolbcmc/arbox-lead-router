import type { LeadData, ValidationResult } from '@/types/lead';

export function validateLead(lead: LeadData): ValidationResult {
  const errors: string[] = [];

  if (!lead.phone && !lead.email) {
    errors.push('Lead must include at least a phone number or email address.');
  }

  if (lead.email && !/^\S+@\S+\.\S+$/.test(lead.email)) {
    errors.push('Email address is invalid.');
  }

  if (lead.phone) {
    const digits = lead.phone.replace(/\D/g, '');
    if (digits.length < 6) errors.push('Phone number is too short.');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}
