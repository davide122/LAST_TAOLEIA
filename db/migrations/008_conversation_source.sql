-- 008_conversation_source.sql
-- Where a conversation started: a QR code in a hotel, an info point totem... (?src=<slug>). Additive only.
BEGIN;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS source VARCHAR(64);
CREATE INDEX IF NOT EXISTS idx_conversations_source ON conversations(source) WHERE source IS NOT NULL;
COMMIT;
