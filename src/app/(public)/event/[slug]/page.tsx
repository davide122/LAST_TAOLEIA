import { notFound } from "next/navigation";
import { PublicActions, PublicPage, publicTextLink } from "@/features/sharing/PublicPage";
import { ShareButton } from "@/features/sharing/ShareButton";
import { PUBLIC_PAGE, STRINGS } from "@/lib/i18n";
import { imageUrl } from "@/lib/image-url";
import { safeHttpUrl } from "@/lib/itinerary";
import { publicPath, publicSlug } from "@/lib/public-links";
import { publicMetadata } from "@/lib/social-metadata";
import { eventTime, pageParams, publicEvent, requireCanonical } from "@/server/sharing/public-pages";

type Props = PageProps<"/event/[slug]">;

export async function generateMetadata(props: Props) {
  const { slug, lang } = await pageParams(props);
  const event = await publicEvent(slug, lang);
  return event ? publicMetadata(event.social) : { robots: { index: false, follow: false } };
}

export default async function EventPage(props: Props) {
  const params = await pageParams(props);
  const { lang } = params;
  const result = await publicEvent(params.slug, lang);
  if (!result) notFound();
  const { event, social } = result;
  requireCanonical("event", params, social.slug);

  const copy = PUBLIC_PAGE[lang];
  const labels = STRINGS[lang];
  const venue = event.venue_name || event.place_name;
  const venuePath = event.activity_id && event.place_base_name &&
    publicPath("place", publicSlug(event.activity_id, event.place_base_name), lang);
  const photo = safeHttpUrl(event.image_url) ?? safeHttpUrl(event.place_image);
  const source = safeHttpUrl(event.source_url);
  const tickets = safeHttpUrl(event.ticket_url);

  return (
    <PublicPage lang={lang} kind="event" slug={social.slug}>
      <article className="space-y-6">
        <header className="space-y-3">
          <p className="text-sm font-semibold tracking-wide text-terracotta-700">{copy.event} · {copy.location}</p>
          <h1 className="wrap-break-word font-display text-4xl leading-[1.05] sm:text-6xl">{event.title}</h1>
          <p className="flex flex-wrap gap-2 text-sm font-semibold text-lagoon-900">
            <time dateTime={event.starts_at.toISOString()}>{eventTime(event.starts_at, lang)}</time>
            {event.ends_at && event.ends_at > event.starts_at && <> <span aria-hidden="true">–</span> <time dateTime={event.ends_at.toISOString()}>{eventTime(event.ends_at, lang)}</time></>}
          </p>
        </header>

        {photo && (
          // eslint-disable-next-line @next/next/no-img-element -- editorial images are sized through the image CDN
          <img src={imageUrl(photo, { w: 1000, h: 625 })} alt="" width={1000} height={625} fetchPriority="high"
            className="aspect-[16/10] w-full rounded-3xl bg-sand-200 object-cover sm:aspect-video" />
        )}

        {event.description && <p className="max-w-prose wrap-break-word whitespace-pre-line text-base leading-relaxed text-lagoon-800 sm:text-lg">{event.description}</p>}

        <PublicActions lang={lang} action={copy.askEvent} question={copy.eventQuestion(event.title)}>
          <ShareButton path={publicPath("event", social.slug, lang)} title={event.title} lang={lang} />
        </PublicActions>

        {(venue || event.address || event.source_name || source || tickets || event.price_label) && (
          <dl className="divide-y divide-sand-200 rounded-3xl bg-sand-100 px-5 text-sm sm:px-7">
            {(venue || event.address) && <div className="py-4">
              <dt className="font-semibold">{copy.venue}</dt>
              <dd className="mt-1 space-y-1">
                {venuePath ? <a className={publicTextLink} href={venuePath}>{venue}</a> : <span>{venue}</span>}
                {event.address && <p>{event.address}</p>}
              </dd>
            </div>}
            {(tickets || event.price_label) && <div className="py-4">
              <dt className="font-semibold">{labels.tickets}</dt>
              <dd className="mt-1">{tickets ? <a className={publicTextLink} href={tickets}>{event.price_label || labels.tickets}</a> : event.price_label}</dd>
            </div>}
            {(event.source_name || source) && <div className="py-4">
              <dt className="font-semibold">{copy.source}</dt>
              <dd className="mt-1">{source ? <a className={publicTextLink} href={source}>{event.source_name || new URL(source).hostname}</a> : event.source_name}</dd>
            </div>}
          </dl>
        )}
      </article>
    </PublicPage>
  );
}
