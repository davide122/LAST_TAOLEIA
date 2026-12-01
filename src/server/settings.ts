import "server-only";
import { query, queryOne } from "./db";

export const partnerDisclosureKey = "show_partner_label";

export async function showsPartnerLabels() {
  const setting = await queryOne<{ value: boolean }>("SELECT value FROM app_settings WHERE key = $1", [partnerDisclosureKey]);
  return setting?.value !== false;
}

export async function setPartnerLabels(show: boolean) {
  await query(
    `INSERT INTO app_settings (key, value) VALUES ($1, to_jsonb($2::boolean))
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [partnerDisclosureKey, show],
  );
}

// The disclosure switch affects visibility. Sponsorship ranking has its own rules.
export const PARTNER_LABEL_SQL = `COALESCE((SELECT value <> 'false'::jsonb FROM app_settings WHERE key = $3), true)
  AND EXISTS (
    SELECT 1 FROM activity_payments p
     WHERE p.activity_id = a.id AND p.currency = 'EUR' AND $2::date BETWEEN p.period_start AND p.period_end
  )`;
