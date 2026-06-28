import { prisma } from '@/lib/prisma';

export const MASK = '••••••••';

export type SettingDefinition = {
  key: string;
  label: string;
  group: 'arbox' | 'facebook' | 'googleSheets' | 'security';
  isSecret: boolean;
  defaultValue?: string;
};

export const SETTING_DEFINITIONS: SettingDefinition[] = [
  { key: 'arboxApiBaseUrl', label: 'Arbox API Base URL', group: 'arbox', isSecret: false },
  { key: 'arboxAuthType', label: 'Auth Type', group: 'arbox', isSecret: false, defaultValue: 'Bearer Token' },
  { key: 'arboxApiKey', label: 'API Key / Token', group: 'arbox', isSecret: true },
  { key: 'arboxApiKeyHeaderName', label: 'API Key Header Name', group: 'arbox', isSecret: false, defaultValue: 'Authorization' },
  { key: 'arboxLeadCreateEndpoint', label: 'Lead Create Endpoint', group: 'arbox', isSecret: false },
  { key: 'facebookVerifyToken', label: 'Facebook Verify Token', group: 'facebook', isSecret: true },
  { key: 'facebookAppSecret', label: 'Facebook App Secret', group: 'facebook', isSecret: true },
  { key: 'facebookPageId', label: 'Facebook Page ID', group: 'facebook', isSecret: false },
  { key: 'facebookFormIds', label: 'Facebook Form IDs', group: 'facebook', isSecret: false },
  { key: 'googleSheetsEnabled', label: 'Enable Google Sheets Logging', group: 'googleSheets', isSecret: false, defaultValue: 'false' },
  { key: 'googleSpreadsheetId', label: 'Spreadsheet ID', group: 'googleSheets', isSecret: false },
  { key: 'googleSheetName', label: 'Sheet Name', group: 'googleSheets', isSecret: false, defaultValue: 'Leads' },
  { key: 'googleServiceAccountEmail', label: 'Service Account Email', group: 'googleSheets', isSecret: false },
  { key: 'googlePrivateKey', label: 'Private Key', group: 'googleSheets', isSecret: true },
  { key: 'websiteWebhookSecret', label: 'Website Webhook Secret', group: 'security', isSecret: true },
  { key: 'adminPasswordPlaceholder', label: 'Admin Password Placeholder', group: 'security', isSecret: true }
];

const definitionMap = new Map(SETTING_DEFINITIONS.map((setting) => [setting.key, setting]));

export function isKnownSettingKey(key: string) {
  return definitionMap.has(key);
}

export function isSecretSetting(key: string) {
  return definitionMap.get(key)?.isSecret ?? false;
}

export async function getRawSettingsMap() {
  const rows = await prisma.appSetting.findMany();
  const settings: Record<string, string> = {};

  for (const definition of SETTING_DEFINITIONS) {
    const row = rows.find((item) => item.key === definition.key);
    settings[definition.key] = row?.value ?? definition.defaultValue ?? '';
  }

  return settings;
}

export async function getSettingValue(key: string) {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return row?.value ?? definitionMap.get(key)?.defaultValue ?? '';
}

export async function getSettingsForClient() {
  const rows = await prisma.appSetting.findMany();

  return SETTING_DEFINITIONS.map((definition) => {
    const row = rows.find((item) => item.key === definition.key);
    const rawValue = row?.value ?? definition.defaultValue ?? '';

    return {
      ...definition,
      value: definition.isSecret && rawValue ? MASK : rawValue,
      hasValue: Boolean(rawValue)
    };
  });
}

export async function saveSettings(input: Record<string, unknown>) {
  const updates = [];

  for (const [key, value] of Object.entries(input)) {
    const definition = definitionMap.get(key);
    if (!definition) continue;

    const nextValue = typeof value === 'string' ? value.trim() : String(value ?? '').trim();

    // When the UI sends the masked value back, preserve the existing stored secret.
    if (definition.isSecret && nextValue === MASK) continue;

    updates.push(
      prisma.appSetting.upsert({
        where: { key },
        create: {
          key,
          value: nextValue,
          isSecret: definition.isSecret
        },
        update: {
          value: nextValue,
          isSecret: definition.isSecret
        }
      })
    );
  }

  await prisma.$transaction(updates);
  return getSettingsForClient();
}

export function assertSettingsReady(settings: Record<string, string>, keys: string[]) {
  const missing = keys.filter((key) => !settings[key]);
  return {
    ready: missing.length === 0,
    missing
  };
}

// TODO: For production, encrypt secret setting values at rest before saving to the database.
// This V1 keeps the implementation runnable locally and masks secrets in API responses/UI.
