import { requireAdminPage } from "@/server/auth/guard";
import Link from "next/link";
import { listItineraries } from "@/server/admin/itineraries";
import { Badge, ButtonLink, EmptyState, formatDate, PageHeader } from "@/features/admin/ui";

export default async function ItinerariesPage() {
  await requireAdminPage();
  const itineraries = await listItineraries();
  return (
    <>
      <PageHeader
        title="Itinerari"
        subtitle="Percorsi giorno per giorno da proporre ai visitatori"
        actions={<ButtonLink href="/admin/itineraries/new" variant="accent">Nuovo itinerario</ButtonLink>}
      />
      {itineraries.length === 0 ? (
        <EmptyState title="Nessun itinerario">Crea il primo, ad esempio «Taormina in un giorno».</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {itineraries.map((it) => (
            <li key={it.id}>
              <Link href={`/admin/itineraries/${it.id}`} className="block rounded-2xl bg-white p-5 shadow-sm ring-1 ring-lagoon-900/5 transition hover:ring-terracotta-400">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-xl">{it.title}</p>
                  <Badge tone={it.published ? "good" : "neutral"}>{it.published ? "Pubblicato" : "Bozza"}</Badge>
                </div>
                <p className="mt-1 text-sm text-lagoon-700/70">
                  {it.days} {it.days === 1 ? "giorno" : "giorni"} · {it.stops} {it.stops === 1 ? "tappa" : "tappe"}
                </p>
                <p className="mt-3 text-xs text-lagoon-700/50">Aggiornato {formatDate(it.updated_at)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
