ALTER TABLE "Lead"
  ADD COLUMN "courseId" TEXT,
  ADD COLUMN "courseName" TEXT NOT NULL DEFAULT '';

CREATE TABLE "Course" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CampaignCourseMapping" (
  "id" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT '',
  "campaignId" TEXT NOT NULL DEFAULT '',
  "campaignName" TEXT NOT NULL DEFAULT '',
  "courseId" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CampaignCourseMapping_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Lead_courseId_idx" ON "Lead"("courseId");
CREATE UNIQUE INDEX "Course_name_key" ON "Course"("name");
CREATE INDEX "CampaignCourseMapping_courseId_idx" ON "CampaignCourseMapping"("courseId");
CREATE INDEX "CampaignCourseMapping_source_idx" ON "CampaignCourseMapping"("source");
CREATE INDEX "CampaignCourseMapping_campaignId_idx" ON "CampaignCourseMapping"("campaignId");
CREATE INDEX "CampaignCourseMapping_campaignName_idx" ON "CampaignCourseMapping"("campaignName");
CREATE UNIQUE INDEX "CampaignCourseMapping_source_campaignId_campaignName_key"
  ON "CampaignCourseMapping"("source", "campaignId", "campaignName");

ALTER TABLE "Lead"
  ADD CONSTRAINT "Lead_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "Course"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "CampaignCourseMapping"
  ADD CONSTRAINT "CampaignCourseMapping_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "Course"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
