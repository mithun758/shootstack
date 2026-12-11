-- A kit is sent to the creator before they choose dates, so a DRAFT booking has no dates yet.
-- Non-destructive: only relaxes NOT NULL. The submit transition requires both dates.
ALTER TABLE "Booking" ALTER COLUMN "pickupAt" DROP NOT NULL;
ALTER TABLE "Booking" ALTER COLUMN "returnAt" DROP NOT NULL;
