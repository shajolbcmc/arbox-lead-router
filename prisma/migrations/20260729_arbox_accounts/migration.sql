-- Add account-specific Arbox connections and bind existing routing data to the primary account.
CREATE TABLE IF NOT EXISTS "ArboxAccount" (
  "id"                TEXT NOT NULL PRIMARY KEY,
  "name"              TEXT NOT NULL,
  "baseUrl"           TEXT NOT NULL DEFAULT 'https://arboxserver.arboxapp.com/api/public/v3',
  "apiKey"            TEXT NOT NULL,
  "authType"          TEXT NOT NULL DEFAULT 'api-key',
  "headerName"        TEXT NOT NULL DEFAULT 'api-key',
  "endpoint"          TEXT NOT NULL DEFAULT '/leads',
  "defaultSourceId"   TEXT NOT NULL DEFAULT '',
  "defaultStatusId"   TEXT NOT NULL DEFAULT '',
  "defaultAssigneeId" TEXT NOT NULL DEFAULT '',
  "allowSms"          TEXT NOT NULL DEFAULT 'yes',
  "allowEmail"        TEXT NOT NULL DEFAULT 'yes',
  "isActive"          BOOLEAN NOT NULL DEFAULT true,
  "isDefault"         BOOLEAN NOT NULL DEFAULT false,
  "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO "ArboxAccount" (
  "id", "name", "baseUrl", "apiKey", "authType", "headerName", "endpoint",
  "defaultSourceId", "defaultStatusId", "defaultAssigneeId", "allowSms", "allowEmail",
  "isActive", "isDefault"
)
VALUES (
  'arbox-account-primary',
  'חשבון Arbox ראשי',
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxBaseUrl'), 'https://arboxserver.arboxapp.com/api/public/v3'),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxApiKey'), ''),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxAuthType'), 'api-key'),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxHeaderName'), 'api-key'),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxEndpoint'), '/leads'),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxDefaultSourceId'), ''),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxDefaultStatusId'), ''),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxDefaultAssigneeId'), ''),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxAllowSms'), 'yes'),
  COALESCE((SELECT "value" FROM "AppSetting" WHERE "key" = 'arboxAllowEmail'), 'yes'),
  true,
  true
)
ON CONFLICT ("id") DO NOTHING;

CREATE UNIQUE INDEX IF NOT EXISTS "ArboxAccount_single_default_idx"
  ON "ArboxAccount" ("isDefault")
  WHERE "isDefault" = true;

DO $$ BEGIN
  ALTER TABLE "ArboxAccount"
    ADD CONSTRAINT "ArboxAccount_default_must_be_active"
    CHECK (NOT "isDefault" OR "isActive");
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "arboxAccountId" TEXT;
UPDATE "Branch" SET "arboxAccountId" = 'arbox-account-primary' WHERE "arboxAccountId" IS NULL;
ALTER TABLE "Branch" ALTER COLUMN "arboxAccountId" SET NOT NULL;

ALTER TABLE "RoutingRule" ADD COLUMN IF NOT EXISTS "arboxAccountId" TEXT;
UPDATE "RoutingRule" AS rule
SET "arboxAccountId" = branch."arboxAccountId"
FROM "Branch" AS branch
WHERE rule."branchId" = branch."id" AND rule."arboxAccountId" IS NULL;
ALTER TABLE "RoutingRule" ALTER COLUMN "arboxAccountId" SET NOT NULL;

ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "resolvedArboxAccountId" TEXT;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "resolvedArboxAccountName" TEXT NOT NULL DEFAULT '';
UPDATE "Lead"
SET "resolvedArboxAccountId" = 'arbox-account-primary',
    "resolvedArboxAccountName" = 'חשבון Arbox ראשי'
WHERE "resolvedArboxAccountId" IS NULL AND "resolvedBranchId" <> '';

DO $$ BEGIN
  ALTER TABLE "Branch"
    ADD CONSTRAINT "Branch_arboxAccountId_fkey"
    FOREIGN KEY ("arboxAccountId") REFERENCES "ArboxAccount"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "RoutingRule"
    ADD CONSTRAINT "RoutingRule_arboxAccountId_fkey"
    FOREIGN KEY ("arboxAccountId") REFERENCES "ArboxAccount"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Lead"
    ADD CONSTRAINT "Lead_resolvedArboxAccountId_fkey"
    FOREIGN KEY ("resolvedArboxAccountId") REFERENCES "ArboxAccount"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "Branch_arboxAccountId_idx" ON "Branch"("arboxAccountId");
CREATE INDEX IF NOT EXISTS "RoutingRule_arboxAccountId_idx" ON "RoutingRule"("arboxAccountId");
CREATE INDEX IF NOT EXISTS "Lead_resolvedArboxAccountId_idx" ON "Lead"("resolvedArboxAccountId");
