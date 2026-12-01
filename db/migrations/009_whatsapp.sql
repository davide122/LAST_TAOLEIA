-- 009_whatsapp.sql
-- Conversation memory for the WhatsApp channel. The phone number is never stored:
-- only a keyed hash of it (HMAC with WHATSAPP_APP_SECRET). Additive only.
BEGIN;
CREATE TABLE IF NOT EXISTS whatsapp_sessions (
  wa_hash CHAR(64) PRIMARY KEY,
  session_id UUID NOT NULL,
  response_id VARCHAR(200),
  lang VARCHAR(5) NOT NULL DEFAULT 'it',
  note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_updated ON whatsapp_sessions(updated_at);
COMMIT;
