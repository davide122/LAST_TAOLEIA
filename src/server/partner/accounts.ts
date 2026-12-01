import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auditedTransaction } from "../admin/audit";
import type { AdminSession, PartnerSession } from "../auth/session";
import { query, queryOne } from "../db";

const COST = 12;
// Compare unknown and disabled accounts at the same cost as active accounts.
const DUMMY_HASH = "$2b$12$e6eSM4jaw0tyuq3zyDDd2.ggXQjQQFq1/vO4XJ0.eKOM9aHlEuvjq";
const Email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const Password = z.string().min(1).refine((value) => !bcrypt.truncates(value));

export const PartnerAccountInput = z.object({ name: z.string().trim().min(2).max(120), email: Email });
export const PartnerLoginInput = z.object({ email: Email, password: Password });
export const NewPartnerPassword = Password.refine((value) => value.length >= 12);

export function listPartnerAccounts(activityId: number) {
  return query<{ id: number; name: string; email: string; disabled: boolean; last_login_at: string | null }>(
    "SELECT id, name, email, disabled, last_login_at::text FROM partner_users WHERE activity_id = $1 ORDER BY id", [activityId],
  );
}

export async function createPartnerAccount(activityId: number, input: z.infer<typeof PartnerAccountInput>, actor: AdminSession) {
  const password = randomBytes(18).toString("base64url");
  const passwordHash = await bcrypt.hash(password, COST);
  const created = await auditedTransaction(actor, (tx) => tx.query(
    `INSERT INTO partner_users (activity_id, name, email, password_hash) VALUES ($1, $2, $3, $4)
     ON CONFLICT DO NOTHING RETURNING id`,
    [activityId, input.name, input.email, passwordHash],
  ));
  return created.length ? password : null;
}

export async function resetPartnerPassword(activityId: number, id: number, actor: AdminSession) {
  const password = randomBytes(18).toString("base64url");
  const passwordHash = await bcrypt.hash(password, COST);
  const updated = await auditedTransaction(actor, (tx) => tx.query(
    `UPDATE partner_users SET password_hash = $3, must_change_password = true, temporary_password_used = false,
                              session_version = session_version + 1
      WHERE activity_id = $1 AND id = $2 RETURNING id`,
    [activityId, id, passwordHash],
  ));
  return updated.length ? password : null;
}

export async function setPartnerDisabled(activityId: number, id: number, disabled: boolean, actor: AdminSession) {
  const updated = await auditedTransaction(actor, (tx) => tx.query(
    `UPDATE partner_users SET disabled = $3, session_version = session_version + 1
      WHERE activity_id = $1 AND id = $2 RETURNING id`,
    [activityId, id, disabled],
  ));
  return updated.length > 0;
}

type Account = { id: number; activity_id: number; session_version: number; must_change_password: boolean };
function sessionFromAccount(account: Account): PartnerSession {
  return { userId: account.id, activityId: account.activity_id, version: account.session_version, mustChangePassword: account.must_change_password };
}

export async function authenticatePartner(input: z.infer<typeof PartnerLoginInput>) {
  const account = await queryOne<Account & { password_hash: string }>(
    `SELECT id, activity_id, session_version, must_change_password, password_hash FROM partner_users
      WHERE lower(email) = $1 AND NOT disabled AND (NOT must_change_password OR NOT temporary_password_used)`, [input.email],
  );
  const valid = await bcrypt.compare(input.password, account?.password_hash ?? DUMMY_HASH);
  if (!account || !valid) return null;

  // Compare the version at the write so a reset or concurrent temporary login invalidates this attempt.
  const updated = await queryOne<Account>(
    `UPDATE partner_users SET last_login_at = now(), temporary_password_used = must_change_password
      WHERE id = $1 AND activity_id = $2 AND session_version = $3 AND NOT disabled
        AND (NOT must_change_password OR NOT temporary_password_used)
      RETURNING id, activity_id, session_version, must_change_password`,
    [account.id, account.activity_id, account.session_version],
  );
  return updated ? sessionFromAccount(updated) : null;
}

export async function replaceTemporaryPassword(session: PartnerSession, password: string) {
  const passwordHash = await bcrypt.hash(password, COST);
  const updated = await queryOne<Account>(
    `UPDATE partner_users SET password_hash = $4, must_change_password = false, temporary_password_used = false,
                              session_version = session_version + 1
      WHERE id = $1 AND activity_id = $2 AND session_version = $3 AND NOT disabled
        AND must_change_password AND temporary_password_used
      RETURNING id, activity_id, session_version, must_change_password`,
    [session.userId, session.activityId, session.version, passwordHash],
  );
  return updated ? sessionFromAccount(updated) : null;
}
