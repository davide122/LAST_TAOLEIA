BEGIN;

CREATE TABLE IF NOT EXISTS outreach_contacts (
  id SERIAL PRIMARY KEY,
  business_name TEXT NOT NULL CHECK (btrim(business_name) <> ''),
  category TEXT,
  zone TEXT,
  address TEXT,
  reason TEXT,
  plan TEXT,
  email TEXT CHECK (email = lower(btrim(email)) AND email <> ''),
  contact_name TEXT,
  phone TEXT,
  website TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN
    ('new', 'ready', 'sent', 'replied', 'interested', 'declined', 'unsubscribed', 'bounced')),
  subject TEXT,
  body TEXT,
  generated_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  unsubscribe_token UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  notes TEXT,
  consent_evidence TEXT CHECK (btrim(consent_evidence) <> ''),
  public_email BOOLEAN NOT NULL DEFAULT false,
  -- Commit the claim before SMTP. If delivery becomes uncertain, keep the claim
  -- so a retry after a timeout or crash cannot send a second introduction.
  send_claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS outreach_contact_business
  ON outreach_contacts (lower(btrim(business_name)));
CREATE UNIQUE INDEX IF NOT EXISTS outreach_contact_email
  ON outreach_contacts (email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_contact_ready
  ON outreach_contacts (id) WHERE status = 'ready' AND sent_at IS NULL AND send_claimed_at IS NULL;

CREATE TABLE IF NOT EXISTS outreach_suppressions (
  email TEXT PRIMARY KEY CHECK (email = lower(btrim(email)) AND email <> ''),
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribe', 'bounce', 'manual')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS outreach_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled BOOLEAN NOT NULL DEFAULT false,
  daily_limit INTEGER NOT NULL DEFAULT 15 CHECK (daily_limit BETWEEN 1 AND 40),
  running_until TIMESTAMPTZ,
  run_id UUID
);
INSERT INTO outreach_settings (singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION touch_outreach_contact() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'touch_outreach_contact'
                  AND tgrelid = 'outreach_contacts'::regclass) THEN
    CREATE TRIGGER touch_outreach_contact BEFORE UPDATE ON outreach_contacts
      FOR EACH ROW EXECUTE FUNCTION touch_outreach_contact();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'outreach_contacts'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON outreach_contacts
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('outreach', 'Contatto attività');
  END IF;
END;
$$;

COMMIT;
