import Link from "next/link";
import { requireAdminPage } from "@/server/auth/guard";
import { listPartners } from "@/server/admin/reports";
import { ButtonLink, EmptyState, formatCalendarDate, formatMoney, PageHeader } from "@/features/admin/ui";

export default async function PartnersPage() {
  await requireAdminPage("admin");
  const partners = await listPartners();
  return (
    <>
      <PageHeader title="Partner" subtitle="Attività con almeno un pagamento registrato"
        actions={<ButtonLink href="/api/admin/partners/export" prefetch={false}>Esporta CSV</ButtonLink>} />
      {partners.length ? (
        <>
          <p className="mb-4 text-sm text-lagoon-700">
            Il costo per apertura divide la quota in euro della copertura degli ultimi 30 giorni per le schede mostrate nello stesso periodo.
          </p>
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-lagoon-900/5">
            <table className="w-full text-left text-sm">
              <thead className="bg-sand-50">
                <tr>{["Attività", "Incassi totali", "Incassi quest’anno", "Copertura attiva", "Aperture (30 gg)", "Costo / apertura"].map((heading) => (
                  <th key={heading} className="p-3">{heading}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-sand-100">
                {partners.map((partner) => (
                  <tr key={partner.id}>
                    <th scope="row" className="p-3">
                      <Link href={`/admin/activities/${partner.id}#sponsorizzazione`} className="hover:underline">{partner.name}</Link>
                      <Link href={`/admin/activities/${partner.id}/report`} className="block text-xs font-normal underline">Report</Link>
                    </th>
                    <td className="p-3 tabular-nums">{formatMoney(partner.all_cents)}</td>
                    <td className="p-3 tabular-nums">{formatMoney(partner.year_cents)}</td>
                    <td className="p-3">{partner.active_from && partner.active_until
                      ? `${formatCalendarDate(partner.active_from)} – ${formatCalendarDate(partner.active_until)}` : "Inattiva"}</td>
                    <td className="p-3 tabular-nums">{partner.opens}</td>
                    <td className="p-3 tabular-nums">{partner.cost_per_open === null ? "—" : formatMoney(partner.cost_per_open)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : <EmptyState title="Nessun pagamento registrato" />}
    </>
  );
}
