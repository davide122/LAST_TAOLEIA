import "server-only";
import { z } from "zod";
import type { StaffSession } from "../auth/guard";
import { query } from "../db";
import { redeemableOffer } from "../offers/public";
import { auditedTransaction } from "./audit";
import { editorialTranslations, localDateTime, optionalText, shortText } from "./editorial-input";
import { EntityId } from "./validation";

export const OfferInput = z.object({
  title: shortText,
  description: optionalText(12_000),
  code: z.string().trim().min(1, "Inserisci il codice.").max(100),
  valid_from: localDateTime,
  valid_to: localDateTime,
  max_redemptions: z.union([z.literal("").transform(() => null), z.coerce.number().pipe(EntityId)]),
  active: z.literal("on").optional().transform(Boolean),
  translations: editorialTranslations,
}).refine(({ valid_from, valid_to }) => valid_to > valid_from, {
  path: ["valid_to"], message: "La fine deve essere successiva all’inizio.",
});
type OfferInput = z.infer<typeof OfferInput>;

export type AdminOffer = OfferInput & { id: number; redemptions: number; redeemable: boolean };

export function listActivityOffers(activityId: number) {
  return query<AdminOffer>(
    `SELECT o.id, o.title, o.description, o.code, o.max_redemptions, o.redemptions, o.active, o.translations,
            to_char(o.valid_from AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD"T"HH24:MI') AS valid_from,
            to_char(o.valid_to AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD"T"HH24:MI') AS valid_to,
            (${redeemableOffer}) AS redeemable
       FROM activity_offers o WHERE o.activity_id = $1 ORDER BY o.valid_to DESC, o.id DESC`, [activityId],
  );
}

export async function saveOffer(activityId: number, id: number | null, data: OfferInput, actor: StaffSession) {
  return auditedTransaction(actor, async (tx) => {
    const values = [activityId, data.title, data.description, data.code, data.valid_from, data.valid_to,
      data.max_redemptions, data.active, JSON.stringify(data.translations)];
    const rows = id === null ? await tx.query(
      `INSERT INTO activity_offers (activity_id, title, description, code, valid_from, valid_to,
          max_redemptions, active, translations, created_by)
        VALUES ($1, $2, $3, $4, $5::timestamp AT TIME ZONE 'Europe/Rome', $6::timestamp AT TIME ZONE 'Europe/Rome',
                $7, $8, $9::jsonb, $10) RETURNING id`, [...values, actor.userId],
    ) : await tx.query(
      `UPDATE activity_offers SET title = $2, description = $3, code = $4,
          valid_from = $5::timestamp AT TIME ZONE 'Europe/Rome', valid_to = $6::timestamp AT TIME ZONE 'Europe/Rome',
          max_redemptions = $7, active = $8, translations = $9::jsonb, updated_at = now()
        WHERE activity_id = $1 AND id = $10 AND ($7::int IS NULL OR redemptions <= $7)
        RETURNING id`, [...values, id],
    );
    return rows.length > 0;
  });
}

export async function deleteOffer(activityId: number, id: number, actor: StaffSession) {
  await auditedTransaction(actor, (tx) => tx.query("DELETE FROM activity_offers WHERE activity_id = $1 AND id = $2", [activityId, id]));
}
