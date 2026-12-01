-- Relative to Taormina's calendar so the sponsorship cases stay active over time.
WITH calendar AS (
  SELECT (now() AT TIME ZONE 'Europe/Rome')::date AS today
)
INSERT INTO activity_payments (activity_id, amount_cents, paid_at, period_start, period_end, plan, notes, created_by)
SELECT 2, 15000, today, today - 5, today + 20, 'base', 'Pagamento di prova', 1 FROM calendar
UNION ALL
SELECT 3, 90000, today, today - 15, today + 75, 'premium', NULL, 1 FROM calendar
UNION ALL
SELECT 4, 30000, today - 400, today - 400, today - 370, 'base', NULL, 1 FROM calendar
UNION ALL
SELECT 1, 30000, today - 400, today + 31, today + 60, 'base', NULL, 1 FROM calendar;
