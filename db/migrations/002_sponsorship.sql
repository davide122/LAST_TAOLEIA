BEGIN;

CREATE TABLE IF NOT EXISTS activity_payments (
  id SERIAL PRIMARY KEY,
  activity_id INT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  amount_cents INT NOT NULL CHECK (amount_cents > 0),
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  paid_at DATE NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL CHECK (period_end >= period_start),
  plan VARCHAR(50),
  notes TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_payments_activity_id ON activity_payments(activity_id);
CREATE INDEX IF NOT EXISTS idx_activity_payments_period ON activity_payments(period_start, period_end);

COMMIT;
