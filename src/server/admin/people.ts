import "server-only";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query, queryOne } from "../db";

/* ---------- admins (table: users) ---------- */

export type AdminUser = { id: number; name: string | null; email: string; created_at: string | null };

export async function listAdmins(): Promise<AdminUser[]> {
  // created_at may not exist on older databases; fall back gracefully.
  try {
    return await query(`SELECT id, name, email, created_at::text FROM users ORDER BY id`);
  } catch {
    return query(`SELECT id, name, email, NULL AS created_at FROM users ORDER BY id`);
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
});

export async function createAdmin(input: z.infer<typeof NewAdmin>): Promise<"ok" | "exists"> {
  const exists = await queryOne(`SELECT 1 FROM users WHERE lower(email) = $1`, [input.email]);
  if (exists) return "exists";
  await query(`INSERT INTO users (name, email, password) VALUES ($1, $2, $3)`, [
    input.name,
    input.email,
    await bcrypt.hash(input.password, 12),
  ]);
  return "ok";
}

export async function deleteAdmin(id: number, currentUserId: number): Promise<"ok" | "self" | "last"> {
  if (id === currentUserId) return "self";
  const count = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM users`);
  if ((count?.n ?? 0) <= 1) return "last";
  await query(`DELETE FROM users WHERE id = $1`, [id]);
  return "ok";
}

export async function changePassword(userId: number, current: string, next: string): Promise<"ok" | "wrong"> {
  const user = await queryOne<{ password: string }>(`SELECT password FROM users WHERE id = $1`, [userId]);
  if (!user || !(await bcrypt.compare(current, user.password))) return "wrong";
  await query(`UPDATE users SET password = $2 WHERE id = $1`, [userId, await bcrypt.hash(next, 12)]);
  return "ok";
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
