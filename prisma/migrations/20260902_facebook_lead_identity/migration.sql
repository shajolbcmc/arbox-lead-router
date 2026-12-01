BEGIN;

ALTER TABLE "Lead" ADD COLUMN "facebookLeadId" TEXT;

-- Older webhooks stored the Meta lead ID in the raw payload. Leave invalid
-- rows available for re-import and preserve all existing records.
WITH candidates AS (
  SELECT "id", "createdAt",
         substring("rawPayload" from '"leadgen_id"[[:space:]]*:[[:space:]]*"?([0-9]+)') AS meta_id
  FROM "Lead"
  WHERE "source" = 'facebook' AND "status" <> 'invalid'
), first_lead AS (
  SELECT DISTINCT ON (meta_id) "id", meta_id
  FROM candidates
  WHERE meta_id IS NOT NULL
  ORDER BY meta_id, "createdAt", "id"
)
UPDATE "Lead" AS lead
SET "facebookLeadId" = first_lead.meta_id
FROM first_lead
WHERE lead."id" = first_lead."id";

CREATE UNIQUE INDEX "Lead_facebookLeadId_key" ON "Lead"("facebookLeadId");

COMMIT;
