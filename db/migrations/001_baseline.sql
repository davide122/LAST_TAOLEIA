-- 001_baseline.sql
-- Documents the schema the app relies on, reconstructed from the production code.
-- SAFE TO RUN ON THE PRODUCTION DATABASE: it only creates what is missing.
-- It never drops, renames or rewrites existing tables, columns or rows.

BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255),
  email VARCHAR(255) NOT NULL UNIQUE,
  password TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activities (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL DEFAULT '',
  menu TEXT,
  prices TEXT,
  address TEXT,
  phone_number VARCHAR(50),
  website VARCHAR(255),
  description TEXT,
  category VARCHAR(100),
  google_maps_url TEXT,
  audio_guide_text TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE activities ADD COLUMN IF NOT EXISTS offers TEXT;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS specialties TEXT;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS proposals TEXT;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS ticket_info TEXT;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS opening_hours TEXT;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
-- Resolved map position (Google Maps short links carry no coordinates).
ALTER TABLE activities ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS activity_images (
  id SERIAL PRIMARY KEY,
  activity_id INTEGER REFERENCES activities(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE activity_images ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE activity_images ADD COLUMN IF NOT EXISTS is_main BOOLEAN DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_activity_images_activity_id ON activity_images(activity_id);

CREATE TABLE IF NOT EXISTS activity_translations (
  id SERIAL PRIMARY KEY,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  language_code VARCHAR(5) NOT NULL,
  name VARCHAR(255),
  description TEXT,
  menu TEXT,
  prices TEXT,
  audio_guide_text TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (activity_id, language_code)
);

CREATE TABLE IF NOT EXISTS keywords (
  id SERIAL PRIMARY KEY,
  category VARCHAR(255),
  keyword VARCHAR(255)
);
CREATE TABLE IF NOT EXISTS keyword_translations (
  id SERIAL PRIMARY KEY,
  keyword_id INTEGER NOT NULL,
  language_code VARCHAR(5) NOT NULL,
  keyword VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (keyword_id, language_code)
);
CREATE TABLE IF NOT EXISTS category_translations (
  id SERIAL PRIMARY KEY,
  category_name VARCHAR(255) NOT NULL,
  language_code VARCHAR(5) NOT NULL,
  translated_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (category_name, language_code)
);

CREATE TABLE IF NOT EXISTS conversations (
  id SERIAL PRIMARY KEY,
  thread_id VARCHAR(255) NOT NULL,
  language VARCHAR(5) NOT NULL,
  start_time TIMESTAMPTZ DEFAULT now(),
  end_time TIMESTAMPTZ,
  status VARCHAR(20) DEFAULT 'active',
  user_agent TEXT,
  ip_address VARCHAR(45),
  device_info JSONB,
  performance_metrics JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS session_id VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_conversations_session_id ON conversations(session_id);
CREATE INDEX IF NOT EXISTS idx_conversations_start_time ON conversations(start_time);

CREATE TABLE IF NOT EXISTS conversation_messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB,
  timestamp TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_conversation_id ON conversation_messages(conversation_id);

CREATE TABLE IF NOT EXISTS itineraries (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  days INTEGER NOT NULL DEFAULT 1,
  cover_image VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE itineraries ADD COLUMN IF NOT EXISTS cover_image VARCHAR(255);

CREATE TABLE IF NOT EXISTS itinerary_activities (
  id SERIAL PRIMARY KEY,
  itinerary_id INTEGER NOT NULL REFERENCES itineraries(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  day_index INTEGER NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emailnova (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  token VARCHAR(255),
  is_verified BOOLEAN DEFAULT false,
  questions_left INTEGER DEFAULT 5,
  language VARCHAR(5),
  created_at TIMESTAMPTZ DEFAULT now(),
  registered_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_emailnova_token ON emailnova(token);

-- Speeds up the fuzzy activity search used by the assistant.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_activities_name_trgm ON activities USING gin (name gin_trgm_ops);

COMMIT;
