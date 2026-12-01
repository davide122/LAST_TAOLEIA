-- Legacy schema as the old app created it (before the remaster), plus realistic seed data.
-- Used by integration tests to prove migrations are safe on the production shape.
CREATE TABLE IF NOT EXISTS activities (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  menu TEXT,
  prices TEXT,
  address TEXT,
  phone_number VARCHAR(50),
  website VARCHAR(255),
  description TEXT,
  category VARCHAR(100),
  google_maps_url TEXT,
  audio_guide_text TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS activity_images (
  id SERIAL PRIMARY KEY,
  activity_id INTEGER REFERENCES activities(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_activity_images_activity_id ON activity_images(activity_id); 
-- Aggiungi la colonna updated_at se non esiste
DO $$ 
BEGIN 
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'activities' 
        AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE activities 
        ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    END IF;
END $$;

-- Crea un trigger per aggiornare automaticamente updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Aggiungi il trigger se non esiste
DO $$ 
BEGIN 
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_trigger 
        WHERE tgname = 'update_activities_updated_at'
    ) THEN
        CREATE TRIGGER update_activities_updated_at
            BEFORE UPDATE ON activities
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$; 
-- Schema per le traduzioni delle attività

-- Tabella per le traduzioni delle attività
CREATE TABLE IF NOT EXISTS activity_translations (
  id SERIAL PRIMARY KEY,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  language_code VARCHAR(5) NOT NULL, -- Codice lingua (es. 'it', 'en', 'fr', ecc.)
  name VARCHAR(255),
  description TEXT,
  menu TEXT,
  prices TEXT,
  audio_guide_text TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Vincolo di unicità per evitare traduzioni duplicate per la stessa attività e lingua
  UNIQUE(activity_id, language_code)
);

-- Indice per migliorare le performance delle query per attività
CREATE INDEX IF NOT EXISTS idx_activity_translations_activity_id ON activity_translations(activity_id);

-- Indice per migliorare le performance delle query per lingua
CREATE INDEX IF NOT EXISTS idx_activity_translations_language_code ON activity_translations(language_code);

-- Trigger per aggiornare automaticamente il campo updated_at
CREATE OR REPLACE FUNCTION update_activity_translations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_activity_translations_timestamp') THEN
        CREATE TRIGGER update_activity_translations_timestamp
        BEFORE UPDATE ON activity_translations
        FOR EACH ROW
        EXECUTE FUNCTION update_activity_translations_updated_at();
    END IF;
END $$;
-- Schema per le traduzioni delle categorie

-- Tabella per le traduzioni delle categorie
CREATE TABLE IF NOT EXISTS category_translations (
  id SERIAL PRIMARY KEY,
  category_name VARCHAR(255) NOT NULL, -- Nome della categoria originale (in italiano)
  language_code VARCHAR(5) NOT NULL, -- Codice lingua (es. 'it', 'en', 'fr', ecc.)
  translated_name VARCHAR(255) NOT NULL, -- Nome tradotto della categoria
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Vincolo di unicità per evitare traduzioni duplicate per la stessa categoria e lingua
  UNIQUE(category_name, language_code)
);

-- Indice per migliorare le performance delle query per categoria
CREATE INDEX IF NOT EXISTS idx_category_translations_category_name ON category_translations(category_name);

-- Indice per migliorare le performance delle query per lingua
CREATE INDEX IF NOT EXISTS idx_category_translations_language_code ON category_translations(language_code);

-- Trigger per aggiornare automaticamente il campo updated_at
CREATE OR REPLACE FUNCTION update_category_translations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_category_translations_timestamp') THEN
        CREATE TRIGGER update_category_translations_timestamp
        BEFORE UPDATE ON category_translations
        FOR EACH ROW
        EXECUTE FUNCTION update_category_translations_updated_at();
    END IF;
END $$;
-- Schema per le conversazioni

-- Tabella principale delle conversazioni
CREATE TABLE IF NOT EXISTS conversations (
  id SERIAL PRIMARY KEY,
  thread_id VARCHAR(255) NOT NULL,
  language VARCHAR(5) NOT NULL,
  start_time TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  end_time TIMESTAMP WITH TIME ZONE,
  status VARCHAR(20) DEFAULT 'active',
  user_agent TEXT,
  ip_address VARCHAR(45),
  session_id VARCHAR(255),
  device_info JSONB,
  performance_metrics JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Tabella per i messaggi delle conversazioni
CREATE TABLE IF NOT EXISTS conversation_messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL, -- 'user', 'assistant', 'tool', 'error'
  content TEXT NOT NULL,
  metadata JSONB,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Tabella per i log degli errori
CREATE TABLE IF NOT EXISTS conversation_errors (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
  error_message TEXT NOT NULL,
  error_context JSONB,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indici per migliorare le performance
CREATE INDEX IF NOT EXISTS idx_conversations_thread_id ON conversations(thread_id);
CREATE INDEX IF NOT EXISTS idx_conversations_language ON conversations(language);
CREATE INDEX IF NOT EXISTS idx_conversations_start_time ON conversations(start_time);
CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_conversation_id ON conversation_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_conversation_errors_conversation_id ON conversation_errors(conversation_id);

-- Trigger per aggiornare automaticamente il campo updated_at
CREATE OR REPLACE FUNCTION update_conversations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_conversations_timestamp') THEN
        CREATE TRIGGER update_conversations_timestamp
        BEFORE UPDATE ON conversations
        FOR EACH ROW
        EXECUTE FUNCTION update_conversations_updated_at();
    END IF;
END $$; 
-- Schema per le tabelle degli itinerari

-- Tabella principale degli itinerari
CREATE TABLE IF NOT EXISTS itineraries (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  days INTEGER NOT NULL DEFAULT 1,
  cover_image VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabella per le attività degli itinerari
CREATE TABLE IF NOT EXISTS itinerary_activities (
  id SERIAL PRIMARY KEY,
  itinerary_id INTEGER NOT NULL REFERENCES itineraries(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  day_index INTEGER NOT NULL,
  start_time VARCHAR(5) NOT NULL, -- Formato HH:MM
  end_time VARCHAR(5) NOT NULL,   -- Formato HH:MM
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indici per migliorare le performance
CREATE INDEX IF NOT EXISTS idx_itinerary_activities_itinerary_id ON itinerary_activities(itinerary_id);
CREATE INDEX IF NOT EXISTS idx_itinerary_activities_day_index ON itinerary_activities(day_index);
-- Schema per le traduzioni delle parole chiave

-- Tabella per le traduzioni delle parole chiave
CREATE TABLE IF NOT EXISTS keyword_translations (
  id SERIAL PRIMARY KEY,
  keyword_id INTEGER NOT NULL,
  language_code VARCHAR(5) NOT NULL, -- Codice lingua (es. 'it', 'en', 'fr', ecc.)
  keyword VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Vincolo di unicità per evitare traduzioni duplicate per la stessa parola chiave e lingua
  UNIQUE(keyword_id, language_code)
);

-- Indice per migliorare le performance delle query per parola chiave
CREATE INDEX IF NOT EXISTS idx_keyword_translations_keyword_id ON keyword_translations(keyword_id);

-- Indice per migliorare le performance delle query per lingua
CREATE INDEX IF NOT EXISTS idx_keyword_translations_language_code ON keyword_translations(language_code);

-- Trigger per aggiornare automaticamente il campo updated_at
CREATE OR REPLACE FUNCTION update_keyword_translations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_keyword_translations_timestamp') THEN
        CREATE TRIGGER update_keyword_translations_timestamp
        BEFORE UPDATE ON keyword_translations
        FOR EACH ROW
        EXECUTE FUNCTION update_keyword_translations_updated_at();
    END IF;
END $$;

-- Tables the old code used without a schema file, as its queries imply.
ALTER TABLE activities ADD COLUMN offers TEXT, ADD COLUMN specialties TEXT, ADD COLUMN proposals TEXT, ADD COLUMN ticket_info TEXT, ADD COLUMN opening_hours TEXT;
ALTER TABLE activity_images ADD COLUMN description TEXT, ADD COLUMN is_main BOOLEAN DEFAULT false;
CREATE TABLE users (id SERIAL PRIMARY KEY, name TEXT, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL);
CREATE TABLE keywords (id SERIAL PRIMARY KEY, keyword TEXT, category TEXT);
CREATE TABLE emailnova (id SERIAL PRIMARY KEY, email TEXT UNIQUE, token TEXT, is_verified BOOLEAN DEFAULT false, questions_left INT, created_at TIMESTAMPTZ DEFAULT now(), registered_at TIMESTAMPTZ, language TEXT);

-- Seed. Admin password: taormina-2026-etna
INSERT INTO users (name, email, password) VALUES ('Admin', 'admin@taoleia.test', '$2b$10$E.JB272Tbl7XbZW0f2bIW.rQkg2jOAOYqfySjLCc1aGJu.KHB3u2y');
INSERT INTO activities (name,email,category,description,address,phone_number,website,google_maps_url,audio_guide_text,opening_hours,ticket_info) VALUES
 ('Teatro Antico di Taormina','info@teatro.test','Siti storici','Il teatro greco-romano con vista sull''Etna e sul mare.','Via del Teatro Greco, 1','+39 0942 23220','parchiarcheologici.regione.sicilia.it','https://www.google.com/maps/place/Teatro/@37.8523,15.2920,17z','Benvenuto al Teatro Antico. Costruito dai Greci nel terzo secolo avanti Cristo.','9:00 - 19:00','Intero 10 euro'),
 ('Isola Bella','','Spiagge','La perla del Mar Ionio, riserva naturale.','Via Nazionale','','','https://maps.google.com/?q=37.8505,15.3000','Isola Bella è una piccola isola collegata alla costa.',NULL,NULL),
 ('Ristorante Le Naumachie','x@y.test','Ristoranti','Cucina siciliana nel centro storico.','Via Naumachie','+39 0942 000','','https://example.com/not-a-maps-link',NULL,NULL,NULL),
 ('Bar Teatro','','Bar','Aperitivi.','Corso Umberto','','','',NULL,NULL,NULL);
INSERT INTO activity_images (activity_id,image_url,description,is_main) VALUES (1,'https://example.com/teatro.jpg','Teatro al tramonto',true),(1,'https://example.com/teatro2.jpg',NULL,false);
INSERT INTO activity_translations (activity_id,language_code,name,description) VALUES (1,'en','Ancient Theatre of Taormina','The Greek-Roman theatre overlooking Etna and the sea.');
INSERT INTO keywords (keyword,category) VALUES ('musei','Musei'),('museo','Musei'),('spiagge','Spiagge'),('spiaggia','Spiagge'),('siti storici','Siti storici');
INSERT INTO keyword_translations (keyword_id,language_code,keyword) VALUES (3,'en','beaches');
INSERT INTO category_translations (category_name,language_code,translated_name) VALUES ('Spiagge','en','Beaches');
INSERT INTO emailnova (email,token,is_verified,questions_left,language) VALUES ('old@sub.test','11111111-1111-4111-8111-111111111111',false,5,'it'),('ok@sub.test',NULL,true,5,'en');
INSERT INTO conversations (thread_id,language) VALUES ('resp_legacy','it');
INSERT INTO conversation_messages (conversation_id,role,content) VALUES (1,'user','Dove posso mangiare?');

-- Production has generic keywords that also appear inside place names ("Teatro" in "Teatro Antico").
INSERT INTO keywords (keyword, category) VALUES ('Teatro', 'Eventi');

-- Production categories are free-form lists, singular or plural.
INSERT INTO activities (name, email, category, description, address, google_maps_url)
VALUES ('Spiaggia di Mazzarò', '', 'Itinerari natura, Parco naturale - Spiaggia - Top 5', 'Baia di ciottoli sotto Taormina.', 'Via Nazionale', 'https://maps.google.com/?q=37.8610,15.2950');
