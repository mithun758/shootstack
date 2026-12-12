-- Licensed gear pictures with provenance, a model key and a bin on each item, and the inventory role. Only adds.

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'INVENTORY';

ALTER TABLE "Item" ADD COLUMN "modelKey" TEXT;
ALTER TABLE "Item" ADD COLUMN "bin" TEXT;
CREATE INDEX "Item_modelKey_idx" ON "Item"("modelKey");

CREATE TYPE "GearImageSource" AS ENUM ('UPLOAD', 'WIKIMEDIA', 'UNSPLASH', 'PEXELS');
CREATE TYPE "GearImageStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED');

CREATE TABLE "GearImage" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "modelKey" TEXT NOT NULL,
  "itemId" UUID,
  "storagePath" TEXT NOT NULL,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "source" "GearImageSource" NOT NULL,
  "author" TEXT,
  "licence" TEXT,
  "sourceUrl" TEXT,
  "status" "GearImageStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "isCover" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdBy" UUID,
  "approvedBy" UUID,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "approvedAt" TIMESTAMPTZ,
  CONSTRAINT "GearImage_pkey" PRIMARY KEY ("id"),
  -- A picture from anywhere but our own camera has to say whose it is, under what licence, and where it came from.
  CONSTRAINT "GearImage_provenance" CHECK ("source" = 'UPLOAD' OR ("author" IS NOT NULL AND length(trim("author")) > 0 AND "licence" IS NOT NULL AND length(trim("licence")) > 0 AND "sourceUrl" IS NOT NULL AND length(trim("sourceUrl")) > 0)),
  -- Nothing becomes visible without someone having approved it.
  CONSTRAINT "GearImage_approval" CHECK ("status" <> 'APPROVED' OR "approvedAt" IS NOT NULL)
);
CREATE INDEX "GearImage_modelKey_status_idx" ON "GearImage"("modelKey", "status");
CREATE INDEX "GearImage_itemId_idx" ON "GearImage"("itemId");
-- At most one cover per model gallery (unit photos are not covers of the model).
CREATE UNIQUE INDEX "GearImage_one_cover" ON "GearImage"("modelKey") WHERE "isCover" AND "itemId" IS NULL;
