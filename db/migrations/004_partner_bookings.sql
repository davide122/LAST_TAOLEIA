BEGIN;

CREATE TABLE IF NOT EXISTS partner_users (
  id SERIAL PRIMARY KEY,
  activity_id INT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ,
  disabled BOOLEAN NOT NULL DEFAULT false,
  must_change_password BOOLEAN NOT NULL DEFAULT true,
  temporary_password_used BOOLEAN NOT NULL DEFAULT false,
  session_version INT NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_partner_users_email_ci ON partner_users(lower(email));
CREATE INDEX IF NOT EXISTS idx_partner_users_activity ON partner_users(activity_id, id);
CREATE INDEX IF NOT EXISTS idx_partner_users_booking_contacts ON partner_users(activity_id) WHERE NOT disabled;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'partner_users'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON partner_users
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('partner_user', 'Account area partner');
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  activity_id INT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled')),
  visitor_name TEXT NOT NULL,
  visitor_email TEXT NOT NULL,
  visitor_phone TEXT,
  booking_date DATE NOT NULL,
  booking_time TIME NOT NULL,
  party_size INT NOT NULL CHECK (party_size BETWEEN 1 AND 100),
  notes TEXT,
  language TEXT NOT NULL CHECK (language IN ('it', 'en', 'fr', 'es', 'de')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  consent_at TIMESTAMPTZ NOT NULL,
  request_key UUID UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_bookings_activity_date ON bookings(activity_id, booking_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_activity_status_date ON bookings(activity_id, status, booking_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(booking_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_status_date ON bookings(status, booking_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_messages_suggestions_time ON conversation_messages(timestamp) WHERE metadata ? 'suggestions';
CREATE INDEX IF NOT EXISTS idx_messages_recent_card_turn ON conversation_messages(timestamp DESC NULLS LAST, id DESC)
  WHERE metadata ? 'cards';

INSERT INTO app_settings (key, value) VALUES ('show_partner_amounts', 'true'), ('partner_renewal_email', 'null')
  ON CONFLICT DO NOTHING;
COMMIT;
