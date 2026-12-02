import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import type { PartnerSession } from "../auth/session";
import { transaction } from "../db";
import { auditedTransaction } from "../admin/audit";
import { listActivityOffers, type PartnerOfferInput } from "../admin/offers";
import { redeemableOffer } from "../offers/public";

export function listPartnerOffers({ activityId }: PartnerSession) {
  return listActivityOffers(activityId);
}

const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function offerCode() {
  return "TAO-" + Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

export async function createPartnerOffer(session: PartnerSession, input: z.infer<typeof PartnerOfferInput>) {
  return auditedTransaction(session, async (tx) => {
    // Serialize code selection across partner accounts for this activity.
    await tx.query("SELECT id FROM activities WHERE id = $1 FOR NO KEY UPDATE", [session.activityId]);
    const [existing] = await tx.query<{ id: number; code: string }>(
      "SELECT id, code FROM activity_offers WHERE activity_id = $1 AND partner_request_key = $2",
      [session.activityId, input.request_key],
    );
    if (existing) return existing;
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = input.code ?? offerCode();
      const [offer] = await tx.query<{ id: number; code: string }>(
        `INSERT INTO activity_offers (activity_id, title, description, code, discount_label, valid_from, valid_to,
             max_redemptions, weekdays, review_status, partner_request_key)
           SELECT $1, $2, $3, $4, $5, $6::timestamp AT TIME ZONE 'Europe/Rome', $7::timestamp AT TIME ZONE 'Europe/Rome',
                  $8, $9::smallint[], 'pending', $10
            WHERE NOT EXISTS (SELECT 1 FROM activity_offers WHERE activity_id = $1 AND lower(code) = lower($4))
           RETURNING id, code`,
        [session.activityId, input.title, input.description, code, input.discount_label, input.valid_from, input.valid_to,
          input.max_redemptions, input.weekdays, input.request_key],
      );
      if (offer) return offer;
      if (input.code) return null;
    }
    throw new Error("Impossibile generare un codice offerta.");
  });
}

export const PartnerOfferDecision = z.enum(["pause", "resume", "end"]);

export async function changePartnerOffer(session: PartnerSession, id: number, decision: z.infer<typeof PartnerOfferDecision>) {
  return auditedTransaction(session, async (tx) => {
    const rows = await tx.query(
      `UPDATE activity_offers SET active = ($3 = 'resume'),
              ended_at = CASE WHEN $3 = 'end' THEN now() END, updated_at = now()
        WHERE activity_id = $1 AND id = $2 AND ended_at IS NULL AND valid_to > now()
          AND ($3 = 'end' OR (review_status <> 'rejected' AND active <> ($3 = 'resume')))
        RETURNING id`,
      [session.activityId, id, decision],
    );
    return rows.length > 0;
  });
}

export async function redeemOffer(session: PartnerSession, id: number, requestKey: string) {
  return transaction(async (tx) => {
    const [existing] = await tx.query<{ offer_id: number | null; partner_user_id: number | null }>(
      "SELECT offer_id, partner_user_id FROM offer_redemptions WHERE activity_id = $1 AND request_key = $2",
      [session.activityId, requestKey],
    );
    if (existing) return existing.offer_id === id && existing.partner_user_id === session.userId;

    const [offer] = await tx.query(
      "SELECT id FROM activity_offers WHERE id = $1 AND activity_id = $2 FOR UPDATE", [id, session.activityId],
    );
    if (!offer) return false;

    const [logged] = await tx.query(
      `INSERT INTO offer_redemptions (offer_id, activity_id, partner_user_id, request_key)
        SELECT o.id, o.activity_id, $3, $4 FROM activity_offers o
         WHERE o.id = $1 AND o.activity_id = $2 AND ${redeemableOffer}
        ON CONFLICT (activity_id, request_key) DO NOTHING RETURNING id`, [id, session.activityId, session.userId, requestKey],
    );
    if (logged) {
      await tx.query("UPDATE activity_offers SET redemptions = redemptions + 1, updated_at = now() WHERE id = $1", [id]);
      return true;
    }
    const [retry] = await tx.query(
      "SELECT id FROM offer_redemptions WHERE activity_id = $1 AND request_key = $2 AND offer_id = $3 AND partner_user_id = $4",
      [session.activityId, requestKey, id, session.userId],
    );
    return Boolean(retry);
  });
}
