-- Extra protection that lives in the database itself, so it holds no matter
-- which code path (website, assistant, WebMCP tool, a script) writes the data.

-- 1. A confirmed reservation can't be inserted into a blocked period.
CREATE OR REPLACE FUNCTION bookflow_reject_blocked_reservation() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'confirmed' THEN
    -- serialise with admin block creation for this day
    PERFORM pg_advisory_xact_lock(hashtext('bookflow:' || NEW.date::text));
    IF EXISTS (
      SELECT 1 FROM blocked_times b
      WHERE b.date = NEW.date
        AND (b.room_id IS NULL OR b.room_id = NEW.room_id)
        AND NEW.start_hour >= b.start_hour
        AND NEW.start_hour < b.end_hour
    ) THEN
      RAISE EXCEPTION 'slot_is_blocked' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS reservations_block_guard ON reservations;
--> statement-breakpoint
CREATE TRIGGER reservations_block_guard
  BEFORE INSERT ON reservations
  FOR EACH ROW EXECUTE FUNCTION bookflow_reject_blocked_reservation();
--> statement-breakpoint

-- 2. And the other way round: a block can't be added over an existing reservation.
CREATE OR REPLACE FUNCTION bookflow_reject_block_over_reservation() RETURNS trigger AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('bookflow:' || NEW.date::text));
  IF EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.date = NEW.date
      AND r.status = 'confirmed'
      AND (NEW.room_id IS NULL OR r.room_id = NEW.room_id)
      AND r.start_hour >= NEW.start_hour
      AND r.start_hour < NEW.end_hour
  ) THEN
    RAISE EXCEPTION 'block_over_reservation' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS blocked_times_reservation_guard ON blocked_times;
--> statement-breakpoint
CREATE TRIGGER blocked_times_reservation_guard
  BEFORE INSERT ON blocked_times
  FOR EACH ROW EXECUTE FUNCTION bookflow_reject_block_over_reservation();
