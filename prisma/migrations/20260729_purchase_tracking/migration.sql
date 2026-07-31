-- Add client-managed purchase tracking to leads.
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "purchased" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "purchaseAmount" NUMERIC(14, 2);

-- Purchase amount is meaningful only for leads marked as purchased.
UPDATE "Lead" SET "purchaseAmount" = NULL WHERE "purchased" = false;

DO $$ BEGIN
  ALTER TABLE "Lead"
    ADD CONSTRAINT "Lead_purchaseAmount_non_negative"
    CHECK ("purchaseAmount" IS NULL OR "purchaseAmount" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Lead"
    ADD CONSTRAINT "Lead_purchaseAmount_requires_purchase"
    CHECK ("purchased" OR "purchaseAmount" IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "Lead_purchased_idx" ON "Lead"("purchased");
