BEGIN;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS venue_reminded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS visitor_warned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS decided_via TEXT CHECK (decided_via IN ('partner', 'email', 'backoffice')),
  ADD COLUMN IF NOT EXISTS decline_message TEXT,
  ADD COLUMN IF NOT EXISTS alternative_time TIME;

ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'expired'));

COMMIT;
