import { imageUrl } from "@/lib/image-url";
import type { ActivityCard } from "@/lib/types";

export function ActivityPreview({ card }: { card: ActivityCard }) {
  const image = card.images[0];
  const details = [
    ["Indirizzo", card.address], ["Telefono", card.phone], ["Sito web", card.website], ["Orari", card.openingHours],
    ...(card.facts ?? []).map(({ label, value }) => [label, value]),
    ["Biglietti", card.ticketInfo], ["Prezzi", card.prices], ["Menu", card.menu], ["Specialità", card.specialties], ["Offerte", card.offers],
  ].filter(([, value]) => value?.trim());
  return (
    <aside aria-label="Anteprima della scheda visitatore" className="self-start xl:sticky xl:top-5">
      <h2 className="mb-2 text-sm font-medium">Anteprima visitatore</h2>
      <article className="max-h-[75dvh] overflow-auto rounded-3xl bg-lagoon-900 text-sand-50 shadow-sm">
        {image && /^https?:\/\//i.test(image.url) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl(image.url, { w: 420, h: 236 })} alt={image.alt ?? ""} className="aspect-[16/9] w-full object-cover" />
        )}
        <div className="space-y-3 p-5">
          {card.category && <p className="text-xs font-medium text-terracotta-400">{card.category}</p>}
          <h3 className="font-display text-2xl">{card.name.trim() || "Nome dell’attività"}</h3>
          {card.description && <p className="whitespace-pre-wrap break-words text-sm text-sand-100">{card.description}</p>}
          {details.length > 0 && <dl className="space-y-2 border-t border-sand-100/20 pt-3 text-sm">
            {details.map(([label, value]) => (
              <div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words text-sand-100/80">{value}</dd></div>
            ))}
          </dl>}
          {card.audioGuideText && <p className="inline-block rounded-full bg-sand-50/10 px-3 py-1 text-xs">Audioguida disponibile</p>}
        </div>
      </article>
    </aside>
  );
}
