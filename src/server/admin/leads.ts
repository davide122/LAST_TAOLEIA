import "server-only";
import { z } from "zod";
import { query, queryOne } from "../db";
import type { PlaceKind } from "@/lib/place-kinds";

export const LeadStatus = z.enum(["new", "contacted", "won", "lost"]);
type LeadStatus = z.infer<typeof LeadStatus>;

export const LeadFilters = z.object({
  status: LeadStatus.optional().catch(undefined),
  q: z.string().trim().max(200).catch(""),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});
export const LeadUpdate = z.object({
  status: LeadStatus.optional(),
  notes: z.string().trim().max(4000).transform((value) => value || null).optional(),
});

export const leadStatusLabels: Record<LeadStatus, string> = {
  new: "Nuova", contacted: "Contattata", won: "Acquisita", lost: "Persa",
};

const leadKinds = {
  restaurant: "restaurant", bar: "bar", hotel: "hotel", tour: "tour",
  shop: "shop", wellness: "wellness", culture: "other_business", other: "other_business",
} as const satisfies Record<string, PlaceKind>;

const leadKind = z.enum(Object.keys(leadKinds) as (keyof typeof leadKinds)[]);

type Lead = {
  id: number;
  business_name: string;
  contact_name: string;
  email: string;
  phone: string | null;
  business_type: string | null;
  message: string | null;
  status: LeadStatus;
  created_at: string;
  notes: string | null;
};

export function listAdminLeads({ status, q, page }: z.infer<typeof LeadFilters>) {
  return query<Lead>(
    `SELECT id, business_name, contact_name, email, phone, business_type, message, status, created_at::text, notes
       FROM partner_leads
      WHERE ($1::text IS NULL OR status = $1)
        AND ($2 = '' OR business_name ILIKE $2 OR contact_name ILIKE $2 OR email ILIKE $2)
      ORDER BY created_at DESC, id DESC LIMIT 51 OFFSET $3`,
    [status ?? null, q ? `%${q}%` : "", (page - 1) * 50],
  );
}

export async function countNewLeads() {
  const count = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM partner_leads WHERE status = 'new'");
  return count?.count ?? 0;
}

export async function updateLead(id: number, input: z.infer<typeof LeadUpdate>) {
  const row = await queryOne(
    `UPDATE partner_leads SET status = COALESCE($2, status), notes = CASE WHEN $3 THEN $4 ELSE notes END
      WHERE id = $1 RETURNING id`,
    [id, input.status ?? null, input.notes !== undefined, input.notes ?? null],
  );
  return Boolean(row);
}

export async function wonLeadPrefill(id: number): Promise<{ name: string; kind: PlaceKind } | undefined> {
  const lead = await queryOne<Pick<Lead, "business_name" | "business_type">>(
    "SELECT business_name, business_type FROM partner_leads WHERE id = $1 AND status = 'won'", [id],
  );
  if (!lead) return;
  return { name: lead.business_name, kind: leadKinds[leadKind.catch("other").parse(lead.business_type)] };
}
