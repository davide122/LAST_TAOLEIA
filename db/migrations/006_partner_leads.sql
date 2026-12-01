-- 006_partner_leads.sql
-- Requests from businesses that want to join Taoleia (the public "Per le attività" page).
-- Additive only.
BEGIN;

CREATE TABLE IF NOT EXISTS partner_leads (
  id SERIAL PRIMARY KEY,
  business_name VARCHAR(200) NOT NULL,
  contact_name VARCHAR(200) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(50),
  business_type VARCHAR(50),
  message TEXT,
  language VARCHAR(5),
  status VARCHAR(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'won', 'lost')),
  consent_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_partner_leads_created ON partner_leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_leads_status ON partner_leads(status);

COMMIT;
