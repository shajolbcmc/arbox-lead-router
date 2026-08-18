-- Add a three-state client purchase status while preserving the legacy boolean field.
ALTER TABLE "Lead"
  ADD COLUMN IF NOT EXISTS "purchaseStatus" TEXT NOT NULL DEFAULT 'in_progress';

UPDATE "Lead"
SET "purchaseStatus" = 'purchased'
WHERE "purchased" = true
  AND "purchaseStatus" = 'in_progress';

-- Amounts remain valid only for completed purchases.
UPDATE "Lead"
SET "purchaseAmount" = NULL
WHERE "purchaseStatus" <> 'purchased';

DO $$ BEGIN
  ALTER TABLE "Lead"
    ADD CONSTRAINT "Lead_purchaseStatus_valid"
    CHECK ("purchaseStatus" IN ('in_progress', 'purchased', 'not_relevant'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Lead"
    ADD CONSTRAINT "Lead_purchaseAmount_requires_purchased_status"
    CHECK ("purchaseStatus" = 'purchased' OR "purchaseAmount" IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "Lead_purchaseStatus_idx" ON "Lead"("purchaseStatus");

-- Internal dashboard notes. These are not part of the Arbox lead payload.
CREATE TABLE IF NOT EXISTS "LeadNote" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeadNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeadNote_leadId_createdAt_idx" ON "LeadNote"("leadId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "LeadNote"
    ADD CONSTRAINT "LeadNote_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
