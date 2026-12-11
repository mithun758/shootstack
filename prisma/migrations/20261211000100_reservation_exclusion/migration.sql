CREATE EXTENSION IF NOT EXISTS btree_gist;

-- No two reservations for one item may overlap.
-- period = [pickupAt, returnAt + bufferHours), buffer after return only, half-open.
ALTER TABLE "ItemReservation"
  ADD CONSTRAINT item_reservation_no_overlap
  EXCLUDE USING gist ("itemId" WITH =, period WITH &&);

ALTER TABLE "ItemReservation"
  ADD CONSTRAINT item_reservation_period_valid
  CHECK (NOT isempty(period) AND lower_inf(period) = false AND upper_inf(period) = false);

-- Append-only tables
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER passport_append_only BEFORE UPDATE OR DELETE ON "PassportEntry"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
