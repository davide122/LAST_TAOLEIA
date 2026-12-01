BEGIN;
ALTER TABLE itineraries ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE itineraries ADD COLUMN IF NOT EXISTS audience TEXT;
ALTER TABLE itineraries ADD COLUMN IF NOT EXISTS duration_label TEXT;
ALTER TABLE itinerary_activities ADD COLUMN IF NOT EXISTS activity_id INT REFERENCES activities(id) ON DELETE SET NULL;
ALTER TABLE itinerary_activities ADD COLUMN IF NOT EXISTS activity_link_manual BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_itineraries_published_days ON itineraries(days, id) WHERE published;
CREATE INDEX IF NOT EXISTS idx_itinerary_stops_activity ON itinerary_activities(activity_id) WHERE activity_id IS NOT NULL;
COMMIT;
