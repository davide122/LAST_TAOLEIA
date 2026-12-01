import "server-only";
import { z } from "zod";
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
    SELECT 1 FROM verified_activity_payments p
     WHERE p.activity_id = a.id AND p.currency = 'EUR' AND $2::date BETWEEN p.period_start AND p.period_end
  )`;

export async function getPartnerSettings() {
  const settings = await query<{ key: string; value: unknown }>(
    "SELECT key, value FROM app_settings WHERE key = ANY($1::text[])",
    [["show_partner_amounts", "partner_renewal_email"]],
  );
  const values = new Map(settings.map(({ key, value }) => [key, value]));
  return {
    showAmounts: values.get("show_partner_amounts") !== false,
    renewalEmail: z.email().safeParse(values.get("partner_renewal_email")).data ?? null,
  };
}

export async function setPartnerSettings(showAmounts: boolean, renewalEmail: string | null) {
  await query(
    `INSERT INTO app_settings(key, value)
      VALUES ($1, to_jsonb($2::boolean)), ($3, COALESCE(to_jsonb($4::text), 'null'::jsonb))
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    ["show_partner_amounts", showAmounts, "partner_renewal_email", renewalEmail],
  );
}
