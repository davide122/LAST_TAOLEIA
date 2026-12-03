import { requireAdminPage } from "@/server/auth/guard";
import Link from "next/link";
import { listItineraries } from "@/server/admin/itineraries";
import { Badge, ButtonLink, EmptyState, formatDate, PageHeader } from "@/features/admin/ui";
import { ActionButton } from "@/features/admin/forms";
import { euro, safeHttpUrl } from "@/lib/itinerary";
import { imageUrl } from "@/lib/image-url";
import { duplicateItineraryAction } from "./actions";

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
          {itineraries.map((it) => {
            const cover = safeHttpUrl(it.cover_image);
            return (
              <li key={it.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-lagoon-900/10">
                <Link href={`/admin/itineraries/${it.id}`} className="block transition hover:bg-sand-50">
                  {cover &&
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl(cover, { w: 600, h: 220 })} alt="" className="h-28 w-full bg-sand-200 object-cover" />}
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display text-xl">{it.title}</h2>
                      <Badge tone={it.published ? "good" : "neutral"}>{it.published ? "Pubblicato" : "Bozza"}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-lagoon-700">
                      {it.days} {it.days === 1 ? "giorno" : "giorni"} · {it.stops} {it.stops === 1 ? "tappa" : "tappe"}
                    </p>
                    <p className="mt-1 text-sm text-lagoon-700">
                      {it.total_price === null ? "Prezzo da indicare" : `Circa ${euro(it.total_price, "it")} a persona`}
                      {it.total_price !== null && it.priced_stops < it.stops && " + voci non indicate"}
                    </p>
                    <p className="mt-3 text-xs text-lagoon-700/70">Aggiornato {formatDate(it.updated_at)}</p>
                  </div>
                </Link>
                <div className="px-5 pb-4">
                  <ActionButton action={duplicateItineraryAction.bind(null, it.id)}>Duplica itinerario</ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
