-- Gear imagery, one-time sign-in codes, KYC rejection reason, passport tips and the live-change counters.
-- Everything here only adds: no column, table or value is removed or changed.

ALTER TABLE "Item" ADD COLUMN "imageKey" TEXT;
ALTER TABLE "Item" ADD COLUMN "catalogImagePath" TEXT;

ALTER TABLE "CreatorProfile" ADD COLUMN "kycRejectionReason" TEXT;

ALTER TYPE "PassportKind" ADD VALUE IF NOT EXISTS 'TIP';

CREATE TABLE "OtpChallenge" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "phoneHash" TEXT NOT NULL,
  "ipHash" TEXT,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "resendAfter" TIMESTAMPTZ NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "consumedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OtpChallenge_phoneHash_createdAt_idx" ON "OtpChallenge"("phoneHash", "createdAt");
CREATE INDEX "OtpChallenge_ipHash_createdAt_idx" ON "OtpChallenge"("ipHash", "createdAt");

CREATE TABLE "LiveVersion" (
  "scope" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "LiveVersion_pkey" PRIMARY KEY ("scope")
);
