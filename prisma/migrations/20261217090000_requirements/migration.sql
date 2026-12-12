-- Requirements the customer entered and how they resolved; must-include and suggested kit lines; a city per house. Only adds.
ALTER TABLE "Brief" ADD COLUMN "entered" JSONB;
ALTER TABLE "Brief" ADD COLUMN "resolved" JSONB;
ALTER TABLE "BookingItem" ADD COLUMN "must" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "BookingItem" ADD COLUMN "suggested" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "RentalHouse" ADD COLUMN "city" TEXT NOT NULL DEFAULT 'Bengaluru';
