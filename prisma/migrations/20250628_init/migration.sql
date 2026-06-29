-- Arbox Lead Router — initial schema for Neon PostgreSQL
-- Run once: psql "your-neon-url" -f migration.sql

CREATE TABLE IF NOT EXISTS "Lead" (
  "id"                 TEXT NOT NULL PRIMARY KEY,
  "fullName"           TEXT NOT NULL,
  "firstName"          TEXT NOT NULL,
  "lastName"           TEXT NOT NULL,
  "phone"              TEXT NOT NULL,
  "email"              TEXT NOT NULL,
  "source"             TEXT NOT NULL DEFAULT 'unknown',
  "campaignId"         TEXT NOT NULL DEFAULT '',
  "campaignName"       TEXT NOT NULL DEFAULT '',
  "formId"             TEXT NOT NULL DEFAULT '',
  "formName"           TEXT NOT NULL DEFAULT '',
  "city"               TEXT NOT NULL DEFAULT '',
  "selectedBranch"     TEXT NOT NULL DEFAULT '',
  "resolvedBranchId"   TEXT NOT NULL DEFAULT '',
  "resolvedBranchName" TEXT NOT NULL DEFAULT '',
  "message"            TEXT NOT NULL DEFAULT '',
  "status"             TEXT NOT NULL DEFAULT 'pending',
  "errorMessage"       TEXT NOT NULL DEFAULT '',
  "arboxResponse"      TEXT NOT NULL DEFAULT '',
  "rawPayload"         TEXT NOT NULL DEFAULT '{}',
  "createdAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "Branch" (
  "id"            TEXT NOT NULL PRIMARY KEY,
  "name"          TEXT NOT NULL,
  "arboxBranchId" TEXT NOT NULL,
  "isActive"      BOOLEAN NOT NULL DEFAULT true,
  "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "RoutingRule" (
  "id"        TEXT NOT NULL PRIMARY KEY,
  "name"      TEXT NOT NULL,
  "priority"  INTEGER NOT NULL DEFAULT 0,
  "field"     TEXT NOT NULL,
  "operator"  TEXT NOT NULL,
  "value"     TEXT NOT NULL,
  "branchId"  TEXT NOT NULL,
  "isActive"  BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "RoutingRule_branchId_fkey"
    FOREIGN KEY ("branchId") REFERENCES "Branch"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AppSetting" (
  "id"        TEXT NOT NULL PRIMARY KEY,
  "key"       TEXT NOT NULL,
  "value"     TEXT NOT NULL,
  "isSecret"  BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS "AppSetting_key_key" ON "AppSetting"("key");

CREATE TABLE IF NOT EXISTS "LeadEventLog" (
  "id"        TEXT NOT NULL PRIMARY KEY,
  "leadId"    TEXT NOT NULL,
  "step"      TEXT NOT NULL,
  "status"    TEXT NOT NULL,
  "message"   TEXT NOT NULL,
  "metadata"  TEXT NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "LeadEventLog_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id"                  TEXT NOT NULL PRIMARY KEY,
  "checksum"            TEXT NOT NULL,
  "finished_at"         TIMESTAMPTZ,
  "migration_name"      TEXT NOT NULL,
  "logs"                TEXT,
  "rolled_back_at"      TIMESTAMPTZ,
  "started_at"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
);
