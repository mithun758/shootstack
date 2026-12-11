-- WhatsApp messages are queued as rows (an outbox) and delivered after the change that caused them has committed.
-- Delivery state lives on the row so a failed send can be retried. Consent is explicit and off by default.
ALTER TABLE "Notification"
  ADD COLUMN "sentAt" TIMESTAMPTZ,
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastError" TEXT;

CREATE INDEX "Notification_channel_sentAt_idx" ON "Notification"("channel", "sentAt");

ALTER TABLE "User" ADD COLUMN "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false;
