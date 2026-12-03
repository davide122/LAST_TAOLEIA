import { notFound } from "next/navigation";
import { AvailabilityBadge } from "@/features/availability/AvailabilityBadge";
import { PublicActions, PublicPage, publicTextLink } from "@/features/sharing/PublicPage";
import { ShareButton } from "@/features/sharing/ShareButton";
import { PUBLIC_PAGE, STRINGS } from "@/lib/i18n";
import { imageUrl } from "@/lib/image-url";
import { safeHttpUrl } from "@/lib/itinerary";
import { appPath, publicPath } from "@/lib/public-links";
import { publicMetadata } from "@/lib/social-metadata";
import { pageParams, placeCategory, publicPlace, requireCanonical } from "@/server/sharing/public-pages";

type Props = PageProps<"/place/[slug]">;

export async function generateMetadata(props: Props) {
  const { slug, lang } = await pageParams(props);
  const place = await publicPlace(slug, lang);
  return place ? publicMetadata(place.social) : { robots: { index: false, follow: false } };
}

export default async function PlacePage(props: Props) {
  const params = await pageParams(props);
  const { lang } = params;
  const place = await publicPlace(params.slug, lang);
  if (!place) notFound();
  const { card, social } = place;
  requireCanonical("place", params, social.slug);

  const copy = PUBLIC_PAGE[lang];
  const labels = STRINGS[lang];
  const photos = card.images.flatMap(({ url, alt }) => {
    const safe = safeHttpUrl(url);
    return safe ? [{ url: safe, alt }] : [];
  });
  const details = [
    { label: labels.hours, value: card.openingHours },
    { label: labels.prices, value: card.prices },
    { label: labels.tickets, value: card.ticketInfo },
    ...(card.facts ?? []),
  ].filter(({ value }) => value?.trim());
  const destination = [card.name, card.address || copy.location].join(", ");
  const directions = safeHttpUrl(card.mapsUrl) ?? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;

  return (
    <PublicPage lang={lang} kind="place" slug={social.slug}>
      <article className="space-y-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold tracking-wide text-terracotta-700">{placeCategory(card, lang)} · {copy.location}</p>
            {card.partner && <span className="rounded-full bg-lagoon-900/10 px-2.5 py-1 text-xs font-semibold text-lagoon-800">{labels.partner}</span>}
          </div>
          <h1 className="wrap-break-word font-display text-4xl leading-[1.05] sm:text-6xl">{card.name}</h1>
        </header>

        {photos.length > 0 && (
          <ul role="list" aria-label={labels.photo} tabIndex={photos.length > 1 ? 0 : undefined}
            className="flex aspect-[16/10] snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain rounded-3xl bg-sand-200 sm:aspect-video">
            {photos.map((photo, index) => (
              <li key={index} className={`h-full shrink-0 snap-start ${photos.length > 1 ? "w-[92%] last:w-full sm:w-[83%]" : "w-full"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- editorial images are sized through the image CDN */}
                <img src={imageUrl(photo.url, { w: 1000, h: 625 })} width={1000} height={625}
                  alt={photo.alt?.trim() || (index === 0 ? card.name : "")}
                  loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : undefined}
                  className="size-full object-cover" />
              </li>
            ))}
          </ul>
        )}

        {card.description && <p className="max-w-prose wrap-break-word whitespace-pre-line text-base leading-relaxed text-lagoon-800 sm:text-lg">{card.description}</p>}

        <PublicActions lang={lang} action={copy.askPlace} question={card.name}>
          {card.reservable && <a className="inline-flex min-h-12 items-center rounded-full bg-terracotta-700 px-5 text-sm font-semibold text-sand-50 hover:bg-terracotta-600" href={appPath(lang, { book: String(card.id) })}>{labels.book}</a>}
          <ShareButton path={publicPath("place", social.slug, lang)} title={card.name} lang={lang} />
        </PublicActions>

        <div className="rounded-3xl bg-sand-100 px-5 sm:px-7">
          <dl className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-3 py-4">
            <div className="min-w-0">
              <dt className="font-semibold">{copy.availability}</dt>
              <dd>
                {!card.availability || card.availability.status === "open" ?
                  <span className="text-sm text-lagoon-700">{copy.availableToday}</span> :
                  <AvailabilityBadge availability={card.availability} lang={lang} />}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="sr-only">{labels.directions}</dt>
              <dd className="wrap-break-word text-sm">
                {card.address && <span className="mr-3">{card.address}</span>}
                <a className={publicTextLink} href={directions}>{labels.directions} <span aria-hidden="true">↗</span></a>
              </dd>
            </div>
          </dl>
          {details.length > 0 && <dl className="divide-y divide-sand-200 border-t border-sand-200">
            {details.map(({ label, value }, index) => (
              <div key={index} className="py-4">
                <dt className="font-semibold">{label}</dt>
                <dd className="mt-1 wrap-break-word whitespace-pre-line text-sm leading-relaxed text-lagoon-800">{value}</dd>
              </div>
            ))}
          </dl>}
        </div>
      </article>
    </PublicPage>
  );
}
