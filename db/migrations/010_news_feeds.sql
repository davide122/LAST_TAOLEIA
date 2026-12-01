-- 010_news_feeds.sql
-- Press review: public RSS/Atom feeds of local newspapers and cultural institutions.
-- Only facts and a link are kept (title, date, link, our own one-line summary);
-- article text and photos are never stored or shown to visitors. Events found in
-- the feeds become unpublished drafts in the agenda: a person approves them.
-- Additive only: two new tables, two nullable columns.
BEGIN;

CREATE TABLE IF NOT EXISTS feed_sources (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  -- Feeds already about Taormina (a "taormina" tag) skip the keyword filter.
  needs_keyword BOOLEAN NOT NULL DEFAULT false,
  enabled BOOLEAN NOT NULL DEFAULT true,
  note TEXT,
  etag TEXT,
  last_modified TEXT,
  last_fetched_at TIMESTAMPTZ,
  last_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS feed_items (
  id SERIAL PRIMARY KEY,
  source_id INTEGER NOT NULL REFERENCES feed_sources(id) ON DELETE CASCADE,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- event: announces something visitors can attend; notice: practical news for
  -- visitors (closures, strikes, roadworks); other: everything else.
  kind TEXT NOT NULL DEFAULT 'other' CHECK (kind IN ('event', 'notice', 'other')),
  summary TEXT,
  event_id INTEGER REFERENCES taormina_events(id) ON DELETE SET NULL,
  dismissed BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_feed_items_recent ON feed_items(fetched_at DESC, id DESC);

ALTER TABLE taormina_events
  ADD COLUMN IF NOT EXISTS source_name TEXT,
  ADD COLUMN IF NOT EXISTS source_url TEXT;

-- Feeds checked by hand in December 2026: public, allowed by robots.txt.
INSERT INTO feed_sources (name, url, needs_keyword, note) VALUES
  ('Tempostretto', 'https://www.tempostretto.it/tag/taormina/feed', false, 'Quotidiano online di Messina, tag Taormina'),
  ('LiveSicilia', 'https://livesicilia.it/tag/taormina/feed/', false, 'Quotidiano online siciliano, tag Taormina'),
  ('Normanno', 'https://normanno.com/tag/taormina/feed/', false, 'Testata online di Messina, tag Taormina'),
  ('Fondazione Taormina Arte', 'https://taorminaarte.org/feed/', false, 'Ente organizzatore di Taormina Arte e Taormina Film Festival'),
  ('Taormina.it', 'https://www.taormina.it/feed/', true, 'Portale turistico')
ON CONFLICT (url) DO NOTHING;

-- Adding, switching off or removing a source by staff goes in the change log.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_admin_change'
                  AND tgrelid = 'feed_sources'::regclass) THEN
    CREATE TRIGGER audit_admin_change AFTER INSERT OR UPDATE OR DELETE ON feed_sources
      FOR EACH ROW EXECUTE FUNCTION record_admin_change('feed', 'Fonte notizie');
  END IF;
END;
$$;

COMMIT;
