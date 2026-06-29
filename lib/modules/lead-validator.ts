// lib/modules/lead-validator.ts
import type { LeadData, ValidationResult } from '@/lib/types';

const PHONE_REGEX = /^[+\d]{7,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLead(lead: LeadData): ValidationResult {
  const errors: string[] = [];

  if (!lead.fullName || lead.fullName.trim().length < 2) {
    errors.push('Full name is required and must be at least 2 characters.');
  }

  if (!lead.phone || !PHONE_REGEX.test(lead.phone)) {
    errors.push('Phone number is required and must be 7–20 digits.');
  }

  if (!lead.email || !EMAIL_REGEX.test(lead.email)) {
    errors.push('A valid email address is required.');
  }

  if (!lead.source) {
    errors.push('Lead source is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
