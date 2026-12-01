import { requireAdminApi } from "@/server/auth/guard";
import { csvDownload } from "@/server/admin/csv";
import { listPartners } from "@/server/admin/reports";
import { dateInRome } from "@/server/sponsorship/dates";

export const runtime = "nodejs";

export async function GET() {
  const session = await requireAdminApi("admin");
  if (session instanceof Response) return session;
  const today = dateInRome();
  const rows = await listPartners(today);
  return csvDownload(`taoleia-partner-${today}.csv`, [
    ["Attività", "Incassi totali (EUR)", "Incassi anno (EUR)", "Copertura da", "Copertura a", "Aperture (30 giorni)", "Costo per apertura (EUR)"],
    ...rows.map((row) => [row.name, (row.all_cents / 100).toFixed(2), (row.year_cents / 100).toFixed(2),
      row.active_from, row.active_until, row.opens, row.cost_per_open === null ? "" : (row.cost_per_open / 100).toFixed(2)]),
  ]);
}
