-- Create managed campaigns without changing the existing campaign-to-course mapping table.
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL,
    "courseId" TEXT,
    "arboxAccountId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Campaign_source_idx" ON "Campaign"("source");
CREATE INDEX "Campaign_campaignId_idx" ON "Campaign"("campaignId");
CREATE INDEX "Campaign_name_idx" ON "Campaign"("name");
CREATE INDEX "Campaign_courseId_idx" ON "Campaign"("courseId");
CREATE INDEX "Campaign_arboxAccountId_idx" ON "Campaign"("arboxAccountId");
CREATE UNIQUE INDEX "Campaign_source_campaignId_name_key" ON "Campaign"("source", "campaignId", "name");

ALTER TABLE "Campaign"
ADD CONSTRAINT "Campaign_courseId_fkey"
FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Campaign"
ADD CONSTRAINT "Campaign_arboxAccountId_fkey"
FOREIGN KEY ("arboxAccountId") REFERENCES "ArboxAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve existing course mappings by exposing them in Campaign Management as managed campaigns.
INSERT INTO "Campaign" (
    "id",
    "name",
    "campaignId",
    "source",
    "courseId",
    "arboxAccountId",
    "isActive",
    "createdAt",
    "updatedAt"
)
SELECT
    'campaign_' || "id",
    CASE
      WHEN BTRIM("campaignName") <> '' THEN "campaignName"
      ELSE "campaignId"
    END,
    "campaignId",
    "source",
    "courseId",
    NULL,
    "isActive",
    "createdAt",
    "updatedAt"
FROM "CampaignCourseMapping"
ON CONFLICT ("source", "campaignId", "name") DO NOTHING;
