import { requireAdminPage } from "@/server/auth/guard";
import { query } from "@/server/db";
import { LogoutButton } from "./LogoutButton";

export const dynamic = "force-dynamic";

const COUNTS = [
  ["Attività", "activities"],
  ["Itinerari", "itineraries"],
  ["Conversazioni", "conversations"],
  ["Iscritti newsletter", "emailnova"],
] as const;

export default async function AdminHome() {
  const session = await requireAdminPage();

  // Table names come from the constant list above, never from user input.
  const counts = await Promise.all(
    COUNTS.map(async ([label, table]) => {
      try {
        const rows = await query<{ n: string }>(`SELECT count(*)::text AS n FROM ${table}`);
        return { label, value: rows[0]?.n ?? "0" };
      } catch {
        return { label, value: "—" };
      }
    }),
  );

  return (
    <main className="min-h-dvh bg-sand-100 p-6 text-lagoon-900 sm:p-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-3xl">Backoffice Taoleia</h1>
            <p className="text-sm text-lagoon-700/70">{session.email}</p>
          </div>
          <LogoutButton />
        </header>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {counts.map((c) => (
            <div key={c.label} className="rounded-2xl bg-white p-5 shadow-sm">
              <p className="text-sm text-lagoon-700/70">{c.label}</p>
              <p className="mt-1 font-display text-3xl tabular-nums">{c.value}</p>
            </div>
          ))}
        </section>
        <p className="rounded-2xl border border-dashed border-lagoon-900/20 p-5 text-sm text-lagoon-700/80">
          La gestione di attività, itinerari, traduzioni e analytics arriva con la Fase 2 del remaster.
        </p>
      </div>
    </main>
  );
}
