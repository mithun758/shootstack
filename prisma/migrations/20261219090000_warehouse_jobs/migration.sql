-- Warehouse jobs, pick scans, substitutions, pickup slot and code, and counter hours. Only adds.
-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('PICK', 'HANDOVER', 'RETURN', 'INSPECTION', 'INTAKE');
-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('WAITING', 'OPEN', 'CLAIMED', 'IN_PROGRESS', 'BLOCKED', 'DONE');
-- CreateEnum
CREATE TYPE "JobEventKind" AS ENUM ('CLAIM', 'SCAN', 'PHOTO', 'EXCEPTION', 'NOTIFY', 'SUBSTITUTION', 'DONE');
-- CreateEnum
CREATE TYPE "SubstitutionStatus" AS ENUM ('PROPOSED', 'APPROVED', 'ACCEPTED', 'DECLINED', 'CANCELLED');
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "packedAt" TIMESTAMPTZ,
ADD COLUMN     "pickupCode" TEXT,
ADD COLUMN     "pickupSlot" TIMESTAMPTZ;
-- AlterTable
-- AlterTable
-- AlterTable
ALTER TABLE "RentalHouse" ADD COLUMN     "closesAt" INTEGER NOT NULL DEFAULT 1080,
ADD COLUMN     "opensAt" INTEGER NOT NULL DEFAULT 600;
-- CreateTable
CREATE TABLE "Job" (
    "id" UUID NOT NULL,
    "houseId" UUID NOT NULL,
    "bookingId" UUID,
    "itemId" UUID,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'OPEN',
    "dueAt" TIMESTAMPTZ NOT NULL,
    "claimedBy" UUID,
    "claimedAt" TIMESTAMPTZ,
    "doneAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "JobEvent" (
    "id" UUID NOT NULL,
    "jobId" UUID NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" UUID,
    "kind" "JobEventKind" NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    CONSTRAINT "JobEvent_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "PickScan" (
    "id" UUID NOT NULL,
    "jobId" UUID NOT NULL,
    "bookingItemId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "scannedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scannedBy" UUID NOT NULL,
    "bin" TEXT,
    CONSTRAINT "PickScan_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "Substitution" (
    "id" UUID NOT NULL,
    "bookingItemId" UUID NOT NULL,
    "fromItemId" UUID NOT NULL,
    "toItemId" UUID NOT NULL,
    "status" "SubstitutionStatus" NOT NULL DEFAULT 'PROPOSED',
    "priceDiffPaise" INTEGER NOT NULL DEFAULT 0,
    "depositDiffPaise" INTEGER NOT NULL DEFAULT 0,
    "proposedBy" UUID NOT NULL,
    "decidedBy" UUID,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customerDecisionAt" TIMESTAMPTZ,
    CONSTRAINT "Substitution_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "Job_houseId_status_dueAt_idx" ON "Job"("houseId", "status", "dueAt");
-- CreateIndex
CREATE UNIQUE INDEX "Job_bookingId_type_key" ON "Job"("bookingId", "type");
-- CreateIndex
CREATE INDEX "JobEvent_jobId_at_idx" ON "JobEvent"("jobId", "at");
-- CreateIndex
CREATE UNIQUE INDEX "PickScan_bookingItemId_key" ON "PickScan"("bookingItemId");
-- CreateIndex
CREATE INDEX "Substitution_bookingItemId_status_idx" ON "Substitution"("bookingItemId", "status");
-- CreateIndex
CREATE UNIQUE INDEX "Booking_pickupCode_key" ON "Booking"("pickupCode");
-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "JobEvent" ADD CONSTRAINT "JobEvent_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "PickScan" ADD CONSTRAINT "PickScan_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
