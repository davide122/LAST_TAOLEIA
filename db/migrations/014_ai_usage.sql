BEGIN;

-- One row per paid call to an AI provider, so the backoffice can show what Taoleia costs.
-- OpenAI's cost is computed when the call happens, with the prices of that day, so history
-- stays right when prices change. ElevenLabs bills credits against a subscription: we store
-- the credits and price them in the backoffice with the current plan.
CREATE TABLE IF NOT EXISTS ai_usage (
  id BIGSERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'elevenlabs')),
  feature TEXT NOT NULL CHECK (btrim(feature) <> ''),
  model TEXT,
  input_tokens INT NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  cached_tokens INT NOT NULL DEFAULT 0 CHECK (cached_tokens >= 0),
  output_tokens INT NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  characters INT NOT NULL DEFAULT 0 CHECK (characters >= 0),
  credits NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (credits >= 0),
  cost_usd NUMERIC(12,6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0)
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_at ON ai_usage (at);
CREATE INDEX IF NOT EXISTS idx_ai_usage_provider_at ON ai_usage (provider, at);

-- Prices the backoffice uses to turn usage into euros; editable from "Costi AI".
INSERT INTO app_settings (key, value) VALUES (
  'ai_cost_settings',
  '{"usdToEur": 0.86, "elevenMonthlyEur": 0, "elevenIncludedCredits": 0, "elevenExtraEurPer1k": 0, "elevenRenewalDay": 1}'::jsonb
) ON CONFLICT (key) DO NOTHING;

COMMIT;
