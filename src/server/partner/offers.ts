import "server-only";
import type { PartnerSession } from "../auth/session";
import { query, transaction } from "../db";
import { redeemableOffer } from "../offers/public";

export function listPartnerOffers({ activityId }: PartnerSession) {
  return query<{
    id: number; title: string; description: string | null; code: string; valid_from: string; valid_to: string;
    redemptions: number; max_redemptions: number | null; redeemable: boolean;
  }>(
    `SELECT o.id, o.title, o.description, o.code, o.valid_from::text, o.valid_to::text, o.redemptions,
            o.max_redemptions, (${redeemableOffer}) AS redeemable
       FROM activity_offers o WHERE o.activity_id = $1 ORDER BY redeemable DESC, o.valid_to DESC, o.id DESC`,
    [activityId],
  );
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
