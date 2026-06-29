// lib/prisma/client.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

async function createPrismaClient(): Promise<PrismaClient> {
  const { Pool, neonConfig } = await import('@neondatabase/serverless');
  const { PrismaNeon } = await import('@prisma/adapter-neon');

  if (typeof WebSocket === 'undefined') {
    const ws = await import('ws');
    neonConfig.webSocketConstructor = ws.default ?? (ws as any);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
  const adapter = new PrismaNeon(pool as any);
  return new PrismaClient({ adapter } as any);
}

// Synchronous singleton — initialised lazily on first query
let _prisma: PrismaClient | undefined;
let _init: Promise<PrismaClient> | undefined;

function getPrisma(): PrismaClient {
  if (_prisma) return _prisma;

  // Return a proxy that waits for init on first real call
  if (!_init) {
    _init = createPrismaClient().then(p => { _prisma = p; return p; });
  }

  // Proxy all property accesses — awaits init transparently
  return new Proxy({} as PrismaClient, {
    get(_target, prop) {
      return new Proxy(function () {}, {
        apply(_fn, _thisArg, args) {
          return _init!.then(p => (p as any)[prop](...args));
        },
        get(_fn, method) {
          return (...args: any[]) => _init!.then(p => (p as any)[prop][method](...args));
        },
      });
    },
  });
}

export const prisma: PrismaClient =
  globalForPrisma.prisma ?? (globalForPrisma.prisma = getPrisma());
