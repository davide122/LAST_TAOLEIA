BEGIN;

CREATE TABLE IF NOT EXISTS activity_closures (
  id SERIAL PRIMARY KEY,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('closed', 'full', 'weekly')),
  starts_on DATE,
  ends_on DATE,
  weekday SMALLINT CHECK (weekday BETWEEN 1 AND 7),
  reason TEXT CHECK (char_length(reason) <= 160),
  CHECK (
    (kind = 'weekly' AND weekday IS NOT NULL AND starts_on IS NULL AND ends_on IS NULL)
    OR (kind IN ('closed', 'full') AND weekday IS NULL AND starts_on IS NOT NULL AND ends_on >= starts_on
        AND ends_on IS NOT NULL AND (kind <> 'full' OR starts_on = ends_on))
  )
);
CREATE INDEX IF NOT EXISTS idx_activity_closures_dates ON activity_closures(activity_id, starts_on, ends_on);
CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_closures_weekday ON activity_closures(activity_id, weekday) WHERE weekday IS NOT NULL;

ALTER TABLE activity_offers
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (review_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS discount_label TEXT CHECK (char_length(discount_label) <= 100),
  ADD COLUMN IF NOT EXISTS weekdays SMALLINT[] NOT NULL DEFAULT '{}'
    CHECK (weekdays <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS partner_request_key UUID;
CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_offers_partner_request
  ON activity_offers(activity_id, partner_request_key) WHERE partner_request_key IS NOT NULL;

ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS actor_partner_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_admin_audit_pending_partner ON admin_audit_log(id DESC)
  WHERE actor_partner_id IS NOT NULL AND reviewed_at IS NULL;

CREATE OR REPLACE FUNCTION write_admin_change(
  operation TEXT, entity_type TEXT, subject INTEGER, label TEXT, origin TEXT,
  qualifier TEXT, detail JSONB
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  actor INTEGER := NULLIF(current_setting('taoleia.actor_id', true), '')::int;
  partner_actor INTEGER := NULLIF(current_setting('taoleia.actor_partner_id', true), '')::int;
  role_at_write TEXT := NULLIF(current_setting('taoleia.actor_role', true), '');
  display_name TEXT;
  needs_review BOOLEAN;
BEGIN
  IF actor IS NULL THEN RETURN; END IF;
  IF partner_actor IS NULL THEN
    SELECT NULLIF(name, '') INTO display_name FROM users WHERE id = actor;
    needs_review := role_at_write IS DISTINCT FROM 'admin';
  ELSE
    SELECT NULLIF(name, '') INTO display_name FROM partner_users WHERE id = partner_actor;
    needs_review := entity_type = 'offer' AND operation = 'create';
  END IF;
  INSERT INTO admin_audit_log (actor_id, actor_email, actor_name, actor_role, actor_partner_id, action, entity,
                               entity_id, summary, source_table, subject_key, changes, reviewed_at, reviewed_by)
    VALUES (actor, current_setting('taoleia.actor_email'), display_name, role_at_write, partner_actor, operation,
            entity_type, subject, label, origin, qualifier, detail,
            CASE WHEN NOT needs_review THEN now() END,
            CASE WHEN role_at_write = 'admin' THEN actor END);
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'activity_closures'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON activity_closures
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('closure', 'Chiusura');
  END IF;
END;
$$;

COMMIT;
