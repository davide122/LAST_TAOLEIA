BEGIN;

ALTER TABLE activities ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE activity_payments ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE activity_payments ADD COLUMN IF NOT EXISTS verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
-- Existing rows retain the constant false value without an UPDATE or table rewrite.
-- The new default applies only to later inserts.
ALTER TABLE activity_payments ADD COLUMN IF NOT EXISTS verification_required BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE activity_payments ALTER COLUMN verification_required SET DEFAULT true;

CREATE OR REPLACE FUNCTION initialize_payment_verification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.verification_required := true;
  IF NEW.created_by IS NULL OR EXISTS (SELECT 1 FROM users WHERE id = NEW.created_by AND role = 'admin') THEN
    NEW.verified_at := now();
    NEW.verified_by := NEW.created_by;
  ELSE
    NEW.verified_at := NULL;
    NEW.verified_by := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'initialize_payment_verification'
                  AND tgrelid = 'activity_payments'::regclass) THEN
    CREATE TRIGGER initialize_payment_verification BEFORE INSERT ON activity_payments
      FOR EACH ROW EXECUTE FUNCTION initialize_payment_verification();
  END IF;
END;
$$;

CREATE OR REPLACE VIEW verified_activity_payments AS
  SELECT * FROM activity_payments WHERE verified_at IS NOT NULL OR NOT verification_required;

ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS changes JSONB;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS actor_role TEXT CHECK (actor_role IN ('admin', 'editor'));
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS actor_name TEXT;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS reviewed_by INTEGER;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS review_decision TEXT CHECK (review_decision IN ('approve', 'undo'));
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS source_table TEXT;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS subject_key TEXT;

CREATE INDEX IF NOT EXISTS idx_admin_audit_pending ON admin_audit_log(id DESC)
  WHERE actor_role = 'editor' AND reviewed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_admin_audit_subject ON admin_audit_log(entity, entity_id, id DESC);

CREATE OR REPLACE FUNCTION audit_safe_row(data JSONB) RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  CASE jsonb_typeof(data)
    WHEN 'object' THEN
      RETURN (SELECT COALESCE(jsonb_object_agg(key, audit_safe_row(value)), '{}') FROM jsonb_each(data)
               WHERE key !~* '(password|token|secret)' AND key <> 'updated_at');
    WHEN 'array' THEN
      RETURN (SELECT COALESCE(jsonb_agg(audit_safe_row(value) ORDER BY ordinal), '[]')
                FROM jsonb_array_elements(data) WITH ORDINALITY AS item(value, ordinal));
    ELSE RETURN data;
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION write_admin_change(
  operation TEXT, entity_type TEXT, subject INTEGER, label TEXT, origin TEXT,
  qualifier TEXT, detail JSONB
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  actor INTEGER := NULLIF(current_setting('taoleia.actor_id', true), '')::int;
  role_at_write TEXT := NULLIF(current_setting('taoleia.actor_role', true), '');
  display_name TEXT;
BEGIN
  IF actor IS NULL THEN RETURN; END IF;
  SELECT NULLIF(name, '') INTO display_name FROM users WHERE id = actor;
  INSERT INTO admin_audit_log (actor_id, actor_email, actor_name, actor_role, action, entity, entity_id,
                               summary, source_table, subject_key, changes, reviewed_at, reviewed_by)
    VALUES (actor, current_setting('taoleia.actor_email'), display_name, role_at_write, operation, entity_type, subject,
            label, origin, qualifier, detail,
            CASE WHEN role_at_write = 'admin' THEN now() END,
            CASE WHEN role_at_write = 'admin' THEN actor END);
END;
$$;

CREATE OR REPLACE FUNCTION record_admin_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  previous JSONB := CASE WHEN TG_OP <> 'INSERT' THEN audit_safe_row(to_jsonb(OLD)) END;
  current_row JSONB := CASE WHEN TG_OP <> 'DELETE' THEN audit_safe_row(to_jsonb(NEW)) END;
  subject_row JSONB := COALESCE(current_row, previous);
  subject INTEGER;
  qualifier TEXT;
  detail JSONB;
  operation TEXT := CASE TG_OP WHEN 'INSERT' THEN 'create' WHEN 'UPDATE' THEN 'update' ELSE 'delete' END;
BEGIN
  IF NULLIF(current_setting('taoleia.actor_id', true), '') IS NULL THEN RETURN NULL; END IF;
  CASE TG_TABLE_NAME
    WHEN 'activity_translations' THEN subject := (subject_row->>'activity_id')::int;
    WHEN 'keyword_translations' THEN subject := (subject_row->>'keyword_id')::int;
    WHEN 'category_translations' THEN subject := 0;
    ELSE subject := (subject_row->>'id')::int;
  END CASE;
  qualifier := CASE WHEN TG_TABLE_NAME = 'category_translations' THEN subject_row->>'category_name'
                    ELSE subject_row->>'language_code' END;
  IF TG_OP = 'UPDATE' THEN
    SELECT COALESCE(jsonb_object_agg(key, jsonb_build_object('before', previous->key, 'after', value)), '{}')
      INTO detail FROM jsonb_each(current_row) WHERE previous->key IS DISTINCT FROM value;
    IF detail = '{}' AND NOT (TG_TABLE_NAME IN ('users', 'partner_users')
      AND (to_jsonb(OLD)->'password' IS DISTINCT FROM to_jsonb(NEW)->'password'
        OR to_jsonb(OLD)->'password_hash' IS DISTINCT FROM to_jsonb(NEW)->'password_hash')) THEN
      RETURN NULL;
    END IF;
  ELSE
    detail := subject_row;
  END IF;
  PERFORM write_admin_change(operation, TG_ARGV[0], subject, TG_ARGV[1], TG_TABLE_NAME, qualifier, detail);
  RETURN NULL;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'category_translations'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON category_translations
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('category', 'Traduzione categoria');
  END IF;
END;
$$;

COMMIT;
