import { prisma } from '@/lib/prisma/client';
import type { AppSettings } from '@/lib/types';

// TODO: Add AES-256-GCM encryption-at-rest for secret values before production.

const SECRET_KEYS: (keyof AppSettings)[] = [
  'arboxApiKey', 'facebookAppSecret', 'googlePrivateKey', 'webhookSecret',
];

export const MASK = '••••••••';

const DEFAULTS: AppSettings = {
  arboxBaseUrl: '', arboxApiKey: '', arboxAuthType: 'bearer',
  arboxHeaderName: 'Authorization', arboxEndpoint: '/leads',
  facebookVerifyToken: '', facebookAppSecret: '', facebookPageId: '', facebookFormIds: '',
  googleSheetsEnabled: 'false', googleSheetsId: '', googleSheetsName: 'Leads',
  googleServiceEmail: '', googlePrivateKey: '', webhookSecret: '',
};

export async function getSettings(): Promise<AppSettings> {
  const rows = await prisma.appSetting.findMany();
  const map: Record<string, string> = {};
  for (const row of rows) map[row.key] = row.value;
  const result = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS) as (keyof AppSettings)[]) {
    if (map[key] !== undefined) result[key] = map[key];
  }
  return result;
}

export async function getSetting(key: keyof AppSettings): Promise<string> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return row?.value ?? '';
}

export async function saveSettings(updates: Partial<AppSettings>): Promise<void> {
  await Promise.all(
    Object.entries(updates).map(([key, value]) => {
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
  const result: Record<string, string> = { ...settings };
  for (const key of SECRET_KEYS) {
    if (result[key]) result[key] = MASK;
  }
  return result;
}

export function isSecretKey(key: string): boolean {
  return SECRET_KEYS.includes(key as keyof AppSettings);
}
