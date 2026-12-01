import "server-only";
import { auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { StaffRole } from "../auth/guard";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query, queryOne } from "../db";

/* ---------- admins (table: users) ---------- */

export type AdminUser = { id: number; name: string | null; email: string; role: StaffRole; created_at: string | null };

export async function listAdmins(): Promise<AdminUser[]> {
  // created_at may not exist on older databases; fall back gracefully.
  try {
    return await query(`SELECT id, name, email, role, created_at::text FROM users ORDER BY id`);
  } catch {
    return query(`SELECT id, name, email, role, NULL AS created_at FROM users ORDER BY id`);
  }
}

export const PasswordSchema = z
  .string()
  .min(12, "La password deve avere almeno 12 caratteri")
  .max(200)
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), "Usa lettere e numeri");

export const NewAdmin = z.object({
  name: z.string().trim().min(2, "Nome obbligatorio").max(255),
  email: z.email("Email non valida").max(254).transform((e) => e.toLowerCase().trim()),
  password: PasswordSchema,
  role: StaffRole.default("admin"),
});

export async function createAdmin(input: z.infer<typeof NewAdmin>, actor?: AdminSession): Promise<"ok" | "exists"> {
  const exists = await queryOne(`SELECT 1 FROM users WHERE lower(email) = $1`, [input.email]);
  if (exists) return "exists";
  const hash = await bcrypt.hash(input.password, 12);
  const rows = await auditedTransaction(actor, (tx) => tx.query(
    `INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [input.name, input.email, hash, input.role],
  ));
  return rows.length ? "ok" : "exists";
}

export async function deleteAdmin(id: number, currentUserId: number, actor?: AdminSession): Promise<"ok" | "self" | "last"> {
  if (id === currentUserId) return "self";
  return auditedTransaction(actor, async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(284031)");
    const [current] = await tx.query<{ role: string; others: boolean }>(
      `SELECT role, EXISTS (SELECT 1 FROM users WHERE id <> $1) AS others FROM users WHERE id = $1`,
      [currentUserId],
    );
    if (current?.role !== "admin") throw new Error("Permessi insufficienti.");
    if (!current.others) return "last";
    await tx.query(`DELETE FROM users WHERE id = $1`, [id]);
    return "ok";
  });
}

export async function changePassword(userId: number, current: string, next: string, actor?: AdminSession): Promise<"ok" | "wrong"> {
  const user = await queryOne<{ password: string }>(`SELECT password FROM users WHERE id = $1`, [userId]);
  if (!user || !(await bcrypt.compare(current, user.password))) return "wrong";
  const hash = await bcrypt.hash(next, 12);
  const rows = await auditedTransaction(actor, (tx) => tx.query(
    `UPDATE users SET password = $2 WHERE id = $1 AND password = $3 RETURNING id`,
    [userId, hash, user.password],
  ));
  return rows.length ? "ok" : "wrong";
}

// Only admins may change another account's role. Self-changes are excluded by the action.
export async function changeStaffRole(id: number, role: StaffRole, actor: AdminSession) {
  await auditedTransaction(actor, async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(284031)");
    const [current] = await tx.query<{ role: string }>("SELECT role FROM users WHERE id = $1", [actor.userId]);
    if (current?.role !== "admin") throw new Error("Permessi insufficienti.");
    await tx.query(
      `UPDATE users SET role = $2 WHERE id = $1 AND id <> $3 AND role <> $2`,
      [id, role, actor.userId],
    );
  });
}

/* ---------- newsletter (table: emailnova) ---------- */

export type Subscriber = {
  id: number;
  email: string;
  is_verified: boolean | null;
  language: string | null;
  created_at: string | null;
};

export async function listSubscribers(opts: { verifiedOnly?: boolean } = {}): Promise<Subscriber[]> {
  return query(
    `SELECT id, email, is_verified, language, COALESCE(registered_at, created_at)::text AS created_at
       FROM emailnova
      ${opts.verifiedOnly ? "WHERE is_verified = true" : ""}
      ORDER BY id DESC`,
  );
}

export async function deleteSubscriber(id: number): Promise<void> {
  await query(`DELETE FROM emailnova WHERE id = $1`, [id]);
}
