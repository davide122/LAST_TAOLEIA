import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { queryOne } from "../db";
import { SESSION_COOKIE, verifySessionToken, type AdminSession } from "./session";

export const StaffRole = z.enum(["admin", "editor"]);
export type StaffRole = z.infer<typeof StaffRole>;
export type StaffSession = AdminSession & { role: StaffRole };

// Request-scoped memoization shares the role check between a page and its layout.
export const getAdminSession = cache(async (): Promise<StaffSession | null> => {
  const store = await cookies();
  const session = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await queryOne<{ role: string; email: string }>(
    "SELECT role, email FROM users WHERE id = $1", [session.userId],
  ).catch(() => null);
  const role = StaffRole.safeParse(user?.role);
  return user && role.success ? { userId: session.userId, email: user.email, role: role.data } : null;
});

export async function requireAdminPage(required?: "admin"): Promise<StaffSession> {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (required && session.role !== required) redirect("/admin");
  return session;
}

export async function requireAdminApi(required?: "admin"): Promise<StaffSession | Response> {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (required && session.role !== required) return Response.json({ error: "forbidden" }, { status: 403 });
  return session;
}

export async function requireAdminAction(required?: "admin"): Promise<StaffSession> {
  const session = await getAdminSession();
  if (!session) throw new Error("Accesso richiesto.");
  if (required && session.role !== required) throw new Error("Permessi insufficienti.");
  return session;
}
