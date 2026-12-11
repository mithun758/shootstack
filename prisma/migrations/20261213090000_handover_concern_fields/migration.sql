-- Damage concerns remember when and by whom they were raised, and what was finally settled.
-- Deposits remember the provider refund and when the deposit was settled. Additive only.
ALTER TABLE "DamageConcern"
  ADD COLUMN "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN "raisedBy" UUID,
  ADD COLUMN "finalLines" JSONB;

ALTER TABLE "Deposit"
  ADD COLUMN "refundRef" TEXT,
  ADD COLUMN "settledAt" TIMESTAMPTZ;
