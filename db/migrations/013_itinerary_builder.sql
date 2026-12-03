BEGIN;

ALTER TABLE itineraries
  ADD COLUMN IF NOT EXISTS day_titles TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS best_time TEXT,
  ADD COLUMN IF NOT EXISTS difficulty TEXT CHECK (difficulty IN ('easy', 'moderate', 'demanding')),
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE itinerary_activities
  ALTER COLUMN start_time DROP NOT NULL,
  ALTER COLUMN end_time DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS position INT CHECK (position >= 0),
  ADD COLUMN IF NOT EXISTS duration_minutes INT CHECK (duration_minutes >= 0),
  ADD COLUMN IF NOT EXISTS price_eur NUMERIC(8,2) CHECK (price_eur BETWEEN 0 AND 999999.99),
  ADD COLUMN IF NOT EXISTS price_note TEXT,
  ADD COLUMN IF NOT EXISTS opening_hours TEXT,
  ADD COLUMN IF NOT EXISTS tip TEXT,
  ADD COLUMN IF NOT EXISTS booking_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS travel_to_next TEXT,
  ADD COLUMN IF NOT EXISTS travel_mode TEXT CHECK (travel_mode IN ('walk', 'car', 'bus', 'boat', 'cable_car', 'train')),
  ADD COLUMN IF NOT EXISTS travel_minutes INT CHECK (travel_minutes >= 0),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS link_url TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = 'itinerary_activities'::regclass
      AND conname = 'itinerary_stop_coordinate_pair'
  ) THEN
    ALTER TABLE itinerary_activities ADD CONSTRAINT itinerary_stop_coordinate_pair
      CHECK ((latitude IS NULL) = (longitude IS NULL));
  END IF;
END $$;

WITH ordered AS (
  SELECT id, row_number() OVER (PARTITION BY itinerary_id, day_index ORDER BY start_time, id) - 1 AS position
    FROM itinerary_activities
)
UPDATE itinerary_activities AS stop SET position = ordered.position
  FROM ordered WHERE stop.id = ordered.id AND stop.position IS NULL;

CREATE INDEX IF NOT EXISTS idx_itinerary_stops_position
  ON itinerary_activities (itinerary_id, day_index, position, start_time, id);

COMMIT;
