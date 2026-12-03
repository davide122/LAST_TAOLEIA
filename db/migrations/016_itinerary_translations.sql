-- Machine translations of an itinerary's own texts (header, day titles, stop texts), per language.
-- Shape: { "en": { "source": "<hash of the Italian texts>", "texts": { "title": "...", "s12.tip": "..." } }, ... }
-- A translation whose source hash no longer matches the Italian texts is ignored until it is redone.
BEGIN;
ALTER TABLE itineraries ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb;
COMMIT;
