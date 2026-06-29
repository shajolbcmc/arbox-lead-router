// lib/db/index.ts
// Lightweight JSON-file-backed store. Drop-in for Prisma in this environment.

import path from 'path';
import fs from 'fs';

const DB_PATH = path.join(process.cwd(), 'dev.db.json');

export interface LeadRow {
  id: string; fullName: string; firstName: string; lastName: string;
  phone: string; email: string; source: string; campaignId: string;
  campaignName: string; formId: string; formName: string; city: string;
  selectedBranch: string; resolvedBranchId: string; resolvedBranchName: string;
  message: string; status: string; errorMessage: string; arboxResponse: string;
  rawPayload: string; createdAt: string; updatedAt: string;
}
export interface BranchRow {
  id: string; name: string; arboxBranchId: string; isActive: boolean;
  createdAt: string; updatedAt: string;
}
export interface RuleRow {
  id: string; name: string; priority: number; field: string; operator: string;
  value: string; branchId: string; isActive: boolean; createdAt: string; updatedAt: string;
}
export interface SettingRow {
  id: string; key: string; value: string; isSecret: boolean; createdAt: string; updatedAt: string;
}
export interface EventRow {
  id: string; leadId: string; step: string; status: string;
  message: string; metadata: string; createdAt: string;
}

interface Store {
  leads: LeadRow[];
  branches: BranchRow[];
  routingRules: RuleRow[];
  appSettings: SettingRow[];
  leadEventLogs: EventRow[];
}

// Special filter operators
type InFilter = { in: string[] };
type GteFilter = { gte: Date };

interface LeadWhere {
  id?: string; fullName?: string; firstName?: string; lastName?: string;
  phone?: string; email?: string; source?: string; campaignId?: string;
  campaignName?: string; formId?: string; formName?: string; city?: string;
  selectedBranch?: string; resolvedBranchId?: string; resolvedBranchName?: string;
  message?: string; status?: string | InFilter; errorMessage?: string;
  arboxResponse?: string; rawPayload?: string;
  createdAt?: string | GteFilter; updatedAt?: string;
  OR?: Array<Partial<LeadRow>>;
}

function loadStore(): Store {
  try {
    if (fs.existsSync(DB_PATH)) return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
  } catch { /* ignore */ }
  return { leads: [], branches: [], routingRules: [], appSettings: [], leadEventLogs: [] };
}

let store: Store = loadStore();

function save() {
  try { fs.writeFileSync(DB_PATH, JSON.stringify(store, null, 2)); }
  catch { /* ignore */ }
}

function cuid() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
function now() { return new Date().toISOString(); }

function matchLeadWhere(r: LeadRow, where: LeadWhere): boolean {
  if (where.OR) {
    if (!where.OR.some(cond => Object.entries(cond).every(([k, v]) => r[k as keyof LeadRow] === v))) return false;
  }
  for (const [k, v] of Object.entries(where)) {
    if (k === 'OR') continue;
    if (v === undefined) continue;
    const rowVal = r[k as keyof LeadRow];
    if (typeof v === 'object' && v !== null && 'in' in v) {
      if (!(v as InFilter).in.includes(String(rowVal))) return false;
    } else if (typeof v === 'object' && v !== null && 'gte' in v) {
      if (new Date(String(rowVal)) < (v as GteFilter).gte) return false;
    } else {
      if (rowVal !== v) return false;
    }
  }
  return true;
}

export const prisma = {
  lead: {
    create(data: Omit<LeadRow, 'id' | 'createdAt' | 'updatedAt'>): LeadRow {
      const row: LeadRow = { ...data, id: cuid(), createdAt: now(), updatedAt: now() };
      store.leads.push(row);
      save();
      return row;
    },
    findUnique({ id }: { id: string }): (LeadRow & { events: EventRow[] }) | null {
      const l = store.leads.find(r => r.id === id) ?? null;
      if (!l) return null;
      return { ...l, events: store.leadEventLogs.filter(e => e.leadId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) };
    },
    findFirst(opts: { where?: LeadWhere; select?: Partial<Record<keyof LeadRow, boolean>> }): LeadRow | null {
      return prisma.lead.findMany({ ...opts, take: 1 })[0] ?? null;
    },
    findMany(opts?: {
      where?: LeadWhere;
      orderBy?: { createdAt?: 'asc' | 'desc' };
      skip?: number;
      take?: number;
      select?: Partial<Record<keyof LeadRow, boolean>>;
    }): LeadRow[] {
      let rows = [...store.leads];
      if (opts?.where) rows = rows.filter(r => matchLeadWhere(r, opts.where!));
      rows.sort((a, b) => opts?.orderBy?.createdAt === 'asc'
        ? a.createdAt.localeCompare(b.createdAt)
        : b.createdAt.localeCompare(a.createdAt));
      const skip = opts?.skip ?? 0;
      rows = rows.slice(skip, skip + (opts?.take ?? rows.length));
      if (opts?.select) {
        const keys = Object.keys(opts.select) as (keyof LeadRow)[];
        return rows.map(r => Object.fromEntries(keys.map(k => [k, r[k]])) as unknown as LeadRow);
      }
      return rows;
    },
    count(opts?: { where?: Partial<LeadRow> }): number {
      if (!opts?.where) return store.leads.length;
      return store.leads.filter(r =>
        Object.entries(opts.where!).every(([k, v]) => r[k as keyof LeadRow] === v)
      ).length;
    },
    update({ id }: { id: string }, data: Partial<LeadRow>): LeadRow {
      const idx = store.leads.findIndex(r => r.id === id);
      if (idx === -1) throw new Error(`Lead ${id} not found`);
      store.leads[idx] = { ...store.leads[idx], ...data, updatedAt: now() };
      save();
      return store.leads[idx];
    },
  },

  branch: {
    create(data: Omit<BranchRow, 'id' | 'createdAt' | 'updatedAt'>): BranchRow {
      const row: BranchRow = { ...data, id: cuid(), createdAt: now(), updatedAt: now() };
      store.branches.push(row);
      save();
      return row;
    },
    findMany(opts?: { where?: Partial<BranchRow>; orderBy?: { name?: 'asc'; createdAt?: 'asc' } }): BranchRow[] {
      let rows = [...store.branches];
      if (opts?.where) rows = rows.filter(r => Object.entries(opts.where!).every(([k, v]) => r[k as keyof BranchRow] === v));
      if (opts?.orderBy?.name) rows.sort((a, b) => a.name.localeCompare(b.name));
      if (opts?.orderBy?.createdAt) rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return rows;
    },
    findUnique({ id }: { id: string }): BranchRow | null {
      return store.branches.find(r => r.id === id) ?? null;
    },
    findFirst(opts?: { where?: Partial<BranchRow>; orderBy?: { createdAt?: 'asc' } }): BranchRow | null {
      let rows = [...store.branches];
      if (opts?.where) rows = rows.filter(r => Object.entries(opts.where!).every(([k, v]) => r[k as keyof BranchRow] === v));
      if (opts?.orderBy?.createdAt) rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return rows[0] ?? null;
    },
    update({ id }: { id: string }, data: Partial<BranchRow>): BranchRow {
      const idx = store.branches.findIndex(r => r.id === id);
      if (idx === -1) throw new Error(`Branch ${id} not found`);
      store.branches[idx] = { ...store.branches[idx], ...data, updatedAt: now() };
      save();
      return store.branches[idx];
    },
    delete({ id }: { id: string }): void {
      store.branches = store.branches.filter(r => r.id !== id);
      save();
    },
  },

  routingRule: {
    create(data: Omit<RuleRow, 'id' | 'createdAt' | 'updatedAt'>): RuleRow & { branch: BranchRow | null } {
      const row: RuleRow = { ...data, id: cuid(), createdAt: now(), updatedAt: now() };
      store.routingRules.push(row);
      save();
      return { ...row, branch: prisma.branch.findUnique({ id: row.branchId }) };
    },
    findMany(opts?: {
      where?: Partial<RuleRow>;
      include?: { branch?: boolean };
      orderBy?: { priority?: 'desc' };
    }): (RuleRow & { branch?: BranchRow | null })[] {
      let rows = [...store.routingRules];
      if (opts?.where) rows = rows.filter(r => Object.entries(opts.where!).every(([k, v]) => r[k as keyof RuleRow] === v));
      if (opts?.orderBy?.priority === 'desc') rows.sort((a, b) => b.priority - a.priority);
      if (opts?.include?.branch) return rows.map(r => ({ ...r, branch: prisma.branch.findUnique({ id: r.branchId }) }));
      return rows;
    },
    update({ id }: { id: string }, data: Partial<RuleRow>): RuleRow & { branch: BranchRow | null } {
      const idx = store.routingRules.findIndex(r => r.id === id);
      if (idx === -1) throw new Error(`Rule ${id} not found`);
      store.routingRules[idx] = { ...store.routingRules[idx], ...data, updatedAt: now() };
      save();
      return { ...store.routingRules[idx], branch: prisma.branch.findUnique({ id: store.routingRules[idx].branchId }) };
    },
    delete({ id }: { id: string }): void {
      store.routingRules = store.routingRules.filter(r => r.id !== id);
      save();
    },
  },

  appSetting: {
    findMany(): SettingRow[] { return [...store.appSettings]; },
    findUnique({ key }: { key: string }): SettingRow | null {
      return store.appSettings.find(r => r.key === key) ?? null;
    },
    upsert(opts: {
      where: { key: string };
      update: Partial<SettingRow>;
      create: Omit<SettingRow, 'id' | 'createdAt' | 'updatedAt'>;
    }): SettingRow {
      const idx = store.appSettings.findIndex(r => r.key === opts.where.key);
      if (idx >= 0) {
        store.appSettings[idx] = { ...store.appSettings[idx], ...opts.update, updatedAt: now() };
        save();
        return store.appSettings[idx];
      }
      const row: SettingRow = { ...opts.create, id: cuid(), createdAt: now(), updatedAt: now() };
      store.appSettings.push(row);
      save();
      return row;
    },
  },

  leadEventLog: {
    create(data: Omit<EventRow, 'id' | 'createdAt'>): EventRow {
      const row: EventRow = { ...data, id: cuid(), createdAt: now() };
      store.leadEventLogs.push(row);
      save();
      return row;
    },
  },

  $queryRaw: async () => [{ 1: 1 }],
  _reload() { store = loadStore(); },
};
