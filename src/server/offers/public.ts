import "server-only";
import type { Lang } from "@/lib/i18n";
import { localizeEditorial, type EditorialTranslations } from "../admin/editorial-input";
import { query } from "../db";

export const redeemableOffer = `o.active AND o.review_status = 'approved' AND o.ended_at IS NULL
  AND (cardinality(o.weekdays) = 0 OR extract(isodow FROM now() AT TIME ZONE 'Europe/Rome')::smallint = ANY(o.weekdays))
  AND o.valid_from <= now() AND o.valid_to > now()
  AND (o.max_redemptions IS NULL OR o.redemptions < o.max_redemptions)`;

export async function activeOffersFor(activityId: number, lang: Lang) {
  const rows = await query<{
    title: string; description: string | null; code: string; valid_to: Date; discount_label: string | null; remaining: number | null; translations: EditorialTranslations;
  }>(
    `SELECT o.title, o.description, o.code, o.valid_to, o.discount_label, o.max_redemptions - o.redemptions AS remaining, o.translations
       FROM activity_offers o JOIN activities a ON a.id = o.activity_id AND a.published
      WHERE o.activity_id = $1 AND ${redeemableOffer}
      ORDER BY o.valid_to, o.id`, [activityId],
  );
  return rows.map(({ valid_to, ...row }) => ({ ...localizeEditorial(row, lang), valid_to: valid_to.toISOString() }));
}
