import "server-only";
import { createHash } from "node:crypto";
import { guessPlaceKind } from "@/lib/place-kinds";
import type { StaffSession } from "../auth/guard";
import { query, type Tx } from "../db";
import { auditedTransaction } from "./audit";

const unclassified = "SELECT id, name, category FROM activities WHERE kind IS NULL ORDER BY id";

async function proposeKinds(tx: Tx, lock = false) {
  const activities = await tx.query<{ id: number; name: string; category: string | null }>(
    lock ? `${unclassified} FOR UPDATE` : unclassified,
  );
  const rows = activities.map((activity) => ({ ...activity, kind: guessPlaceKind(activity.category) ?? guessPlaceKind(activity.name) ?? null }));
  const version = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  return { rows, version };
}

export function previewPlaceKinds() {
  return proposeKinds({ query });
}

export async function applyPlaceKinds(actor: StaffSession, version: string) {
  if (actor.role !== "admin") throw new Error("Permessi insufficienti.");
  return auditedTransaction(actor, async (tx) => {
    const proposal = await proposeKinds(tx, true);
    if (proposal.version !== version) return null;
    const matches = proposal.rows.filter(({ kind }) => kind !== null);
    if (!matches.length) return 0;
    // Data classification of existing records keeps their current publication and sponsorship.
    const updated = await tx.query(
      `UPDATE activities a SET kind = proposed.kind, updated_at = now()
         FROM unnest($1::int[], $2::text[]) AS proposed(id, kind)
        WHERE a.id = proposed.id AND a.kind IS NULL RETURNING a.id`,
      [matches.map(({ id }) => id), matches.map(({ kind }) => kind)],
    );
    return updated.length;
  });
}
