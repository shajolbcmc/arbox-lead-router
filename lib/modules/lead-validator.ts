// lib/modules/lead-validator.ts
import type { LeadData, ValidationResult } from '@/lib/types';

const PHONE_REGEX = /^[+\d]{7,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLead(lead: LeadData): ValidationResult {
  const errors: string[] = [];

  if (!lead.fullName || lead.fullName.trim().length < 2) {
    errors.push('נדרש שם מלא באורך של שני תווים לפחות.');
  }

  if (!lead.phone || !PHONE_REGEX.test(lead.phone)) {
    errors.push('נדרש מספר טלפון תקין באורך 7–20 ספרות.');
  }

  if ((lead.email || lead.source !== 'facebook') && !EMAIL_REGEX.test(lead.email)) {
    errors.push('נדרשת כתובת אימייל תקינה.');
  }

  if (!lead.source) {
    errors.push('נדרש מקור ליד.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
