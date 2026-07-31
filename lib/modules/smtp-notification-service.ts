import nodemailer from 'nodemailer';
import type { AppSettings } from '@/lib/types';
import { getSettings, MASK } from './settings-service';
import { safeLogger } from './safe-logger';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RECIPIENTS = 50;
const CONNECTION_TIMEOUT_MS = 12_000;
const SOCKET_TIMEOUT_MS = 20_000;

export interface SmtpConfiguration {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  fromEmail: string;
  recipients: string[];
}

export interface SmtpOperationResult {
  success: boolean;
  skipped?: boolean;
  message: string;
  recipientCount?: number;
}

export interface LeadEmailNotification {
  leadId: string;
  fullName: string;
  phone: string;
  email: string;
  source: string;
  campaignId: string;
  campaignName: string;
  formName: string;
  courseName: string;
  arboxAccountName: string;
  branchName: string;
  assigneeName: string;
  arboxLeadId: string;
}

function normalizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function parseRecipients(value: string): string[] {
  const unique = new Map<string, string>();
  for (const part of value.split(/[;,\n]+/)) {
    const address = part.trim();
    if (!address) continue;
    const key = address.toLowerCase();
    if (!unique.has(key)) unique.set(key, address);
  }
  return [...unique.values()];
}

export function validateSmtpSettings(
  settings: Pick<AppSettings,
    'smtpHost' | 'smtpPort' | 'smtpSecure' | 'smtpUsername' | 'smtpPassword' |
    'smtpFromName' | 'smtpFromEmail' | 'smtpRecipients'>
): { valid: true; configuration: SmtpConfiguration } | { valid: false; error: string } {
  const host = settings.smtpHost.trim();
  const port = Number(settings.smtpPort);
  const username = settings.smtpUsername.trim();
  const password = settings.smtpPassword;
  const fromName = normalizeHeaderValue(settings.smtpFromName || 'מערכת ניהול לידים');
  const fromEmail = (settings.smtpFromEmail.trim() || username).toLowerCase();
  const recipients = parseRecipients(settings.smtpRecipients);

  if (!host || /[\s/\\]/.test(host)) {
    return { valid: false, error: 'נדרש SMTP Host תקין.' };
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { valid: false, error: 'נדרש SMTP Port תקין.' };
  }
  if (!EMAIL_PATTERN.test(username)) {
    return { valid: false, error: 'נדרש SMTP Username בפורמט אימייל תקין.' };
  }
  if (!password || password === MASK) {
    return { valid: false, error: 'נדרש SMTP App Password.' };
  }
  if (!EMAIL_PATTERN.test(fromEmail)) {
    return { valid: false, error: 'כתובת השולח אינה תקינה.' };
  }
  if (recipients.length === 0) {
    return { valid: false, error: 'יש להגדיר לפחות כתובת יעד אחת.' };
  }
  if (recipients.length > MAX_RECIPIENTS) {
    return { valid: false, error: `ניתן להגדיר עד ${MAX_RECIPIENTS} כתובות יעד.` };
  }
  const invalidRecipient = recipients.find(address => !EMAIL_PATTERN.test(address));
  if (invalidRecipient) {
    return { valid: false, error: `כתובת היעד אינה תקינה: ${invalidRecipient}` };
  }

  return {
    valid: true,
    configuration: {
      host,
      port,
      secure: settings.smtpSecure === 'true',
      username,
      password,
      fromName,
      fromEmail,
      recipients,
    },
  };
}

function createTransport(configuration: SmtpConfiguration) {
  return nodemailer.createTransport({
    host: configuration.host,
    port: configuration.port,
    secure: configuration.secure,
    requireTLS: !configuration.secure,
    auth: {
      user: configuration.username,
      pass: configuration.password,
    },
    connectionTimeout: CONNECTION_TIMEOUT_MS,
    greetingTimeout: CONNECTION_TIMEOUT_MS,
    socketTimeout: SOCKET_TIMEOUT_MS,
    tls: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
      servername: configuration.host,
    },
  });
}

function friendlyError(error: unknown): string {
  const details = (typeof error === 'object' && error !== null ? error : {}) as {
    code?: unknown;
    responseCode?: unknown;
    message?: unknown;
  };
  const message = error instanceof Error ? error.message : String(details.message ?? '');
  const code = String(details.code ?? '');
  const responseCode = Number(details.responseCode ?? 0);

  if (responseCode === 535 || /EAUTH|authentication|username|password/i.test(`${code} ${message}`)) {
    return 'אימות SMTP נכשל. בדוק את כתובת Gmail ואת ה־App Password.';
  }
  if (/ETIMEDOUT|timeout/i.test(`${code} ${message}`)) {
    return 'החיבור ל־SMTP לא הושלם בזמן.';
  }
  if (/certificate|TLS|STARTTLS|ESOCKET/i.test(`${code} ${message}`)) {
    return 'החיבור המאובטח ל־SMTP נכשל.';
  }
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(`${code} ${message}`)) {
    return 'SMTP Host לא נמצא.';
  }
  if (/ECONNREFUSED/i.test(`${code} ${message}`)) {
    return 'שרת SMTP דחה את החיבור.';
  }
  return 'פעולת SMTP נכשלה. בדוק את פרטי החיבור.';
}

export async function testSmtpConnection(overrides?: Partial<AppSettings>): Promise<SmtpOperationResult> {
  const saved = await getSettings();
  const merged = { ...saved, ...overrides };
  const validation = validateSmtpSettings(merged);
  if (!validation.valid) return { success: false, message: validation.error };

  const transport = createTransport(validation.configuration);
  try {
    await transport.verify();
    return {
      success: true,
      message: 'החיבור ל־SMTP אומת בהצלחה.',
      recipientCount: validation.configuration.recipients.length,
    };
  } catch (error) {
    safeLogger.warn('smtp-test', 'SMTP connection verification failed', {
      message: error instanceof Error ? error.message : 'unknown',
      host: validation.configuration.host,
      port: validation.configuration.port,
    });
    return { success: false, message: friendlyError(error) };
  } finally {
    transport.close();
  }
}

function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    facebook: 'פייסבוק',
    website: 'אתר',
    manual: 'ידני',
    csv: 'CSV',
    rav_messer: 'רב מסר',
    landing_page: 'דף נחיתה',
    unknown: 'לא ידוע',
  };
  return labels[source] ?? source;
}

function fieldRow(label: string, value: string): string {
  if (!value) return '';
  return `<tr><th style="padding:8px 10px;text-align:right;background:#f8fafc;border:1px solid #e2e8f0;width:180px">${escapeHtml(label)}</th><td dir="auto" style="padding:8px 10px;border:1px solid #e2e8f0">${escapeHtml(value)}</td></tr>`;
}

export async function sendLeadEmailNotification(payload: LeadEmailNotification): Promise<SmtpOperationResult> {
  const settings = await getSettings();
  if (settings.smtpEnabled !== 'true') {
    return { success: true, skipped: true, message: 'התראות האימייל כבויות.' };
  }

  const validation = validateSmtpSettings(settings);
  if (!validation.valid) {
    return { success: false, message: validation.error };
  }

  const timestamp = new Intl.DateTimeFormat('he-IL', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date());
  const subject = `ליד חדש נשלח ל־Arbox: ${normalizeHeaderValue(payload.fullName)}`;
  const fields: Array<[string, string]> = [
    ['שם', payload.fullName],
    ['טלפון', payload.phone],
    ['אימייל', payload.email],
    ['מקור', sourceLabel(payload.source)],
    ['קמפיין', payload.campaignName || payload.campaignId],
    ['טופס', payload.formName],
    ['קורס', payload.courseName],
    ['חשבון Arbox', payload.arboxAccountName],
    ['סניף', payload.branchName],
    ['איש צוות', payload.assigneeName],
    ['מזהה ליד ב־Arbox', payload.arboxLeadId],
    ['מזהה פנימי', payload.leadId],
    ['מועד', timestamp],
  ];
  const text = [
    'ליד חדש נשלח בהצלחה ל־Arbox.',
    '',
    ...fields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
  ].join('\n');
  const html = `<!doctype html><html lang="he" dir="rtl"><body style="font-family:Arial,sans-serif;color:#0f172a;direction:rtl"><div style="max-width:680px;margin:0 auto"><h2 style="margin-bottom:8px">ליד חדש נשלח בהצלחה ל־Arbox</h2><p style="color:#475569;margin-top:0">פרטי הליד והיעד שנבחר:</p><table style="width:100%;border-collapse:collapse;font-size:14px">${fields.map(([label, value]) => fieldRow(label, value)).join('')}</table></div></body></html>`;

  const transport = createTransport(validation.configuration);
  try {
    const info = await transport.sendMail({
      from: {
        name: validation.configuration.fromName,
        address: validation.configuration.fromEmail,
      },
      to: validation.configuration.recipients,
      subject,
      text,
      html,
    });
    const accepted = Array.isArray(info.accepted) ? info.accepted.length : 0;
    const rejected = Array.isArray(info.rejected) ? info.rejected.length : 0;

    if (rejected > 0) {
      return {
        success: false,
        message: 'התראת האימייל נשלחה רק לחלק מהנמענים.',
        recipientCount: accepted,
      };
    }

    return {
      success: true,
      message: 'התראת האימייל נשלחה.',
      recipientCount: accepted || validation.configuration.recipients.length,
    };
  } catch (error) {
    safeLogger.warn('email-notification', 'Lead email notification failed', {
      message: error instanceof Error ? error.message : 'unknown',
      leadId: payload.leadId,
      host: validation.configuration.host,
      recipientCount: validation.configuration.recipients.length,
    });
    return { success: false, message: friendlyError(error) };
  } finally {
    transport.close();
  }
}
