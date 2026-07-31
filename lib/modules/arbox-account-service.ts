import { prisma } from '@/lib/prisma/client';
import type { ArboxAccountConfig } from '@/lib/types';
import { MASK } from './settings-service';

export interface ArboxAccountInput {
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

const DEFAULT_BASE_URL = 'https://arboxserver.arboxapp.com/api/public/v3';

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function yesNo(value: unknown, fallback: 'yes' | 'no' = 'yes'): 'yes' | 'no' {
  return value === 'no' ? 'no' : value === 'yes' ? 'yes' : fallback;
}

function authType(value: unknown): string {
  return ['api-key', 'bearer', 'custom'].includes(String(value)) ? String(value) : 'api-key';
}

export function normalizeArboxAccountInput(body: Record<string, unknown>): ArboxAccountInput {
  return {
    name: clean(body.name),
    baseUrl: clean(body.baseUrl) || DEFAULT_BASE_URL,
    apiKey: clean(body.apiKey),
    authType: authType(body.authType),
    headerName: clean(body.headerName) || 'api-key',
    endpoint: clean(body.endpoint) || '/leads',
    defaultSourceId: clean(body.defaultSourceId),
    defaultStatusId: clean(body.defaultStatusId),
    defaultAssigneeId: clean(body.defaultAssigneeId),
    allowSms: yesNo(body.allowSms),
    allowEmail: yesNo(body.allowEmail),
    isActive: body.isActive !== false,
    isDefault: body.isDefault === true,
  };
}

function toConfig(account: {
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
}): ArboxAccountConfig {
  return { ...account };
}

export async function getArboxAccount(accountId: string): Promise<ArboxAccountConfig | null> {
  if (!accountId) return null;
  const account = await prisma.arboxAccount.findUnique({ where: { id: accountId } });
  return account ? toConfig(account) : null;
}

export async function getActiveArboxAccount(accountId: string): Promise<ArboxAccountConfig | null> {
  if (!accountId) return null;
  const account = await prisma.arboxAccount.findFirst({ where: { id: accountId, isActive: true } });
  return account ? toConfig(account) : null;
}

export async function getDefaultArboxAccount(): Promise<ArboxAccountConfig | null> {
  const account = await prisma.arboxAccount.findFirst({
    where: { isActive: true },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });
  return account ? toConfig(account) : null;
}

export async function getPublicArboxAccounts() {
  const accounts = await prisma.arboxAccount.findMany({
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    include: { _count: { select: { branches: true, routingRules: true, leads: true } } },
  });

  return accounts.map(account => ({
    ...account,
    apiKey: account.apiKey ? MASK : '',
  }));
}

export async function createArboxAccount(input: ArboxAccountInput) {
  return prisma.$transaction(async tx => {
    const count = await tx.arboxAccount.count();
    const shouldBeDefault = input.isDefault || count === 0;

    if (shouldBeDefault && !input.isActive) {
      throw new Error('חשבון Arbox ראשי חייב להיות פעיל.');
    }

    if (shouldBeDefault) {
      await tx.arboxAccount.updateMany({ data: { isDefault: false } });
    }

    return tx.arboxAccount.create({
      data: { ...input, isDefault: shouldBeDefault },
    });
  });
}

export async function updateArboxAccount(accountId: string, input: Partial<ArboxAccountInput>) {
  return prisma.$transaction(async tx => {
    const existing = await tx.arboxAccount.findUnique({ where: { id: accountId } });
    if (!existing) throw new Error('חשבון Arbox לא נמצא.');

    const data = { ...input };
    if (data.apiKey === MASK) delete data.apiKey;

    const willBeActive = data.isActive ?? existing.isActive;
    if (!willBeActive && existing.isDefault) {
      data.isDefault = false;
    }
    const willBeDefault = data.isDefault ?? existing.isDefault;
    if (willBeDefault && !willBeActive) {
      throw new Error('חשבון Arbox ראשי חייב להיות פעיל.');
    }

    const relinquishesDefault = existing.isDefault && !willBeDefault;
    if (relinquishesDefault) {
      const replacement = await tx.arboxAccount.findFirst({
        where: { id: { not: accountId }, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!replacement) throw new Error('חייב להישאר חשבון Arbox ראשי פעיל אחד לפחות.');

      await tx.arboxAccount.update({ where: { id: accountId }, data: { isDefault: false } });
      await tx.arboxAccount.update({ where: { id: replacement.id }, data: { isDefault: true } });
      data.isDefault = false;
    } else if (data.isDefault === true && !existing.isDefault) {
      await tx.arboxAccount.updateMany({ where: { id: { not: accountId } }, data: { isDefault: false } });
    }

    return tx.arboxAccount.update({ where: { id: accountId }, data });
  });
}

export async function deleteArboxAccount(accountId: string) {
  const account = await prisma.arboxAccount.findUnique({
    where: { id: accountId },
    include: { _count: { select: { branches: true, routingRules: true, leads: true } } },
  });
  if (!account) throw new Error('חשבון Arbox לא נמצא.');
  if (account._count.branches || account._count.routingRules || account._count.leads) {
    throw new Error('לא ניתן למחוק חשבון Arbox שמקושר לסניפים, כללי ניתוב או לידים. ניתן להשבית אותו.');
  }

  await prisma.$transaction(async tx => {
    let replacementId = '';
    if (account.isDefault) {
      const replacement = await tx.arboxAccount.findFirst({
        where: { id: { not: accountId }, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!replacement) {
        throw new Error('לא ניתן למחוק את חשבון Arbox הפעיל היחיד.');
      }
      replacementId = replacement.id;
    }

    await tx.arboxAccount.delete({ where: { id: accountId } });
    if (replacementId) {
      await tx.arboxAccount.update({ where: { id: replacementId }, data: { isDefault: true } });
    }
  });
}
