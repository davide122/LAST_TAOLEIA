BEGIN;

ALTER TABLE partner_leads ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS source TEXT;
CREATE INDEX IF NOT EXISTS idx_conversations_source ON conversations(source) WHERE source IS NOT NULL;

-- This relation already exists on some installations.
CREATE TABLE IF NOT EXISTS taormina_events (id SERIAL PRIMARY KEY);
ALTER TABLE taormina_events
  ADD COLUMN IF NOT EXISTS id SERIAL PRIMARY KEY,
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL,
  ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ NOT NULL,
  ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS venue_name TEXT,
  ADD COLUMN IF NOT EXISTS activity_id INTEGER REFERENCES activities(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS ticket_url TEXT,
  ADD COLUMN IF NOT EXISTS price_label TEXT,
  ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sponsored BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'taormina_events_time_order'
                  AND conrelid = 'taormina_events'::regclass) THEN
    ALTER TABLE taormina_events ADD CONSTRAINT taormina_events_time_order CHECK (ends_at >= starts_at);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_taormina_events_upcoming ON taormina_events(starts_at, id) WHERE published;
CREATE INDEX IF NOT EXISTS idx_taormina_events_activity ON taormina_events(activity_id);

CREATE TABLE IF NOT EXISTS activity_offers (
  id SERIAL PRIMARY KEY,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  code TEXT NOT NULL,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_to TIMESTAMPTZ NOT NULL CHECK (valid_to > valid_from),
  max_redemptions INTEGER CHECK (max_redemptions > 0),
  redemptions INTEGER NOT NULL DEFAULT 0 CHECK (redemptions >= 0),
  active BOOLEAN NOT NULL DEFAULT true,
  translations JSONB NOT NULL DEFAULT '{}',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (max_redemptions IS NULL OR redemptions <= max_redemptions)
);
CREATE INDEX IF NOT EXISTS idx_activity_offers_activity ON activity_offers(activity_id, valid_to DESC, id);

CREATE TABLE IF NOT EXISTS offer_redemptions (
  id BIGSERIAL PRIMARY KEY,
  offer_id INTEGER REFERENCES activity_offers(id) ON DELETE SET NULL,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  partner_user_id INTEGER REFERENCES partner_users(id) ON DELETE SET NULL,
  request_key UUID NOT NULL,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (activity_id, request_key)
);
CREATE INDEX IF NOT EXISTS idx_offer_redemptions_activity ON offer_redemptions(activity_id, redeemed_at);
CREATE INDEX IF NOT EXISTS idx_offer_redemptions_offer ON offer_redemptions(offer_id);

CREATE TABLE IF NOT EXISTS traffic_sources (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('hotel', 'bnb', 'infopoint', 'other')),
  activity_id INTEGER REFERENCES activities(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_activity_received ON bookings(activity_id, created_at);

CREATE TABLE IF NOT EXISTS partner_report_sends (
  partner_user_id INTEGER NOT NULL REFERENCES partner_users(id) ON DELETE CASCADE,
  report_month DATE NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  PRIMARY KEY (partner_user_id, report_month)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'taormina_events'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON taormina_events
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('event', 'Evento');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'activity_offers'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON activity_offers
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('offer', 'Offerta');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'traffic_sources'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON traffic_sources
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('source', 'Sorgente QR');
  END IF;
END;
$$;

COMMIT;
