-- Payments: who pays, the provider group they belong to, the hosted link and when it was paid.
-- Additive only. Existing rows are unaffected (all new columns are nullable).
CREATE TYPE "Payer" AS ENUM ('AGENCY', 'CREATOR');

ALTER TABLE "Payment"
  ADD COLUMN "payer" "Payer",
  ADD COLUMN "groupRef" TEXT,
  ADD COLUMN "shortUrl" TEXT,
  ADD COLUMN "providerPaymentId" TEXT,
  ADD COLUMN "paidAt" TIMESTAMPTZ,
  ADD COLUMN "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX "Payment_bookingId_idx" ON "Payment"("bookingId");
CREATE INDEX "Payment_groupRef_idx" ON "Payment"("groupRef");
