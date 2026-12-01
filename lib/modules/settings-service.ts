import { prisma } from '@/lib/prisma/client';
import type { AppSettings } from '@/lib/types';

// TODO: Add AES-256-GCM encryption-at-rest for secret values before production.

const SECRET_KEYS: (keyof AppSettings)[] = [
  'arboxApiKey', 'facebookAppSecret', 'facebookVerifyToken', 'facebookAccessToken', 'googlePrivateKey', 'webhookSecret', 'smtpPassword',
];

export const MASK = '••••••••';

const DEFAULTS: AppSettings = {
  appLanguage: 'he',
  arboxBaseUrl: 'https://arboxserver.arboxapp.com/api/public/v3',
  arboxApiKey: '',
  arboxAuthType: 'api-key',
  arboxHeaderName: 'api-key',
  arboxEndpoint: '/leads',
  arboxDefaultSourceId: '',
  arboxDefaultStatusId: '',
  arboxDefaultAssigneeId: '',
  arboxAllowSms: 'yes',
  arboxAllowEmail: 'yes',
  facebookAppId: '', facebookAccessToken: '', facebookVerifyToken: '', facebookAppSecret: '', facebookPageId: '', facebookFormIds: '',
  googleSheetsEnabled: 'false', googleSheetsId: '', googleSheetsName: 'Leads',
  googleServiceEmail: '', googlePrivateKey: '', webhookSecret: '',
  smtpEnabled: 'false', smtpHost: 'smtp.gmail.com', smtpPort: '465', smtpSecure: 'true',
  smtpUsername: '', smtpPassword: '', smtpFromName: 'מערכת ניהול לידים',
  smtpFromEmail: '', smtpRecipients: '',
};

type StringSettingKey = Exclude<keyof AppSettings, 'appLanguage'>;

const STRING_SETTING_KEYS = Object.keys(DEFAULTS).filter(
  (key): key is StringSettingKey => key !== 'appLanguage'
);

export async function getSettings(): Promise<AppSettings> {
  const rows = await prisma.appSetting.findMany();
  const map: Partial<Record<keyof AppSettings, string>> = {};

  for (const row of rows) {
    map[row.key as keyof AppSettings] = row.value;
  }

  const result: AppSettings = { ...DEFAULTS };

  result.appLanguage = 'he';

  for (const key of STRING_SETTING_KEYS) {
    const value = map[key];
    if (value !== undefined) result[key] = value;
  }

  return result;
}

export async function getSetting(key: keyof AppSettings): Promise<string> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return row?.value ?? '';
}

export async function saveSettings(updates: Partial<AppSettings>): Promise<void> {
  const normalizedUpdates: Partial<AppSettings> = { ...updates, appLanguage: 'he' };

  await prisma.$transaction(
    Object.entries(normalizedUpdates).map(([key, value]) => {
      const isSecret = SECRET_KEYS.includes(key as keyof AppSettings);
      return prisma.appSetting.upsert({
        where: { key },
        update: { value: value ?? '', isSecret },
        create: { key, value: value ?? '', isSecret },
      });
    })
  );
}

export async function getPublicSettings(): Promise<Record<string, string>> {
  const settings = await getSettings();
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(settings)) {
    result[key] = String(value ?? '');
  }

  for (const key of SECRET_KEYS) {
    if (result[key]) result[key] = MASK;
  }

  return result;
}

export function isSecretKey(key: string): boolean {
  return SECRET_KEYS.includes(key as keyof AppSettings);
}
