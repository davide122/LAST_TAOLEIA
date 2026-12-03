import Link from "next/link";
import { requireAdminPage } from "@/server/auth/guard";
import { listPartners } from "@/server/admin/reports";
import { ButtonLink, EmptyState, formatCalendarDate, formatMoney, PageHeader } from "@/features/admin/ui";

export default async function PartnersPage() {
  await requireAdminPage("admin");
  const partners = await listPartners();
  return (
    <>
      <PageHeader title="Partner" subtitle="Attività con almeno un pagamento verificato"
        actions={<ButtonLink href="/api/admin/partners/export" prefetch={false}>Esporta CSV</ButtonLink>} />
      {partners.length ? (
        <>
          <p className="mb-4 text-sm text-lagoon-700">
            Il costo per apertura divide la quota in euro della copertura degli ultimi 30 giorni per le schede mostrate nello stesso periodo.
          </p>
          <ul className="grid gap-3 md:gap-0 md:divide-y md:divide-lagoon-900/10 md:rounded-2xl md:bg-white">
            {partners.map((partner) => (
              <li key={partner.id} className="grid min-w-0 gap-3 rounded-xl bg-white p-4 text-sm ring-1 ring-lagoon-900/5
                md:grid-cols-[minmax(8rem,1fr)_minmax(0,3fr)] md:rounded-none md:ring-0">
                <div>
                  <Link href={`/admin/activities/${partner.id}#sponsorizzazione`} className="font-semibold hover:underline">{partner.name}</Link>
                  <Link href={`/admin/activities/${partner.id}/report`} className="block text-xs underline">Report</Link>
                </div>
                <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  {[
                    ["Incassi totali", formatMoney(partner.all_cents)],
                    ["Incassi quest’anno", formatMoney(partner.year_cents)],
                    ["Copertura attiva", partner.active_from && partner.active_until
                      ? `${formatCalendarDate(partner.active_from)} – ${formatCalendarDate(partner.active_until)}` : "Inattiva"],
                    ["Aperture (30 gg)", partner.opens],
                    ["Costo / apertura", partner.cost_per_open === null ? "—" : formatMoney(partner.cost_per_open)],
                  ].map(([label, value]) => <div key={label}>
                    <dt className="text-xs text-lagoon-700">{label}</dt>
                    <dd className="font-medium tabular-nums">{value}</dd>
                  </div>)}
                </dl>
              </li>
            ))}
          </ul>
        </>
      ) : <EmptyState title="Nessun pagamento verificato" />}
    </>
  );
}
