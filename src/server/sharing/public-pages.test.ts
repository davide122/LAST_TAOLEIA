import { describe, expect, it } from "vitest";
import PlacePage, { generateMetadata as placeMetadata } from "@/app/(public)/place/[slug]/page";
import { generateMetadata as eventMetadata } from "@/app/(public)/event/[slug]/page";
import { generateMetadata as itineraryMetadata } from "@/app/(public)/itinerary/[slug]/page";
import { GET as placeImage } from "@/app/(public)/place/[slug]/opengraph-image.jpg/route";
import { publicSlug } from "@/lib/public-links";
import { socialDescription } from "@/lib/social-metadata";
import { siteUrl } from "@/lib/site";
import { query } from "../db";
import { publicEvent, publicPlace } from "./public-pages";
import { publicSitemap } from "./sitemap";

function props(slug: string, searchParams: Record<string, string> = {}) {
  return { params: Promise.resolve({ slug }), searchParams: Promise.resolve(searchParams) };
}

describe("public share metadata", () => {
  it("uses English by default, keeps supported language variants and drops tracking", async () => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO activities (name, email, description, published, category, prices)
       VALUES ('Teàtro d’Autore', '', 'Descrizione italiana.', true, 'Teatro', '€12') RETURNING id`,
    );
    await query(
      `INSERT INTO activity_translations (activity_id, language_code, name, description)
       VALUES ($1, 'en', 'Ancient Theatre', 'The theatre overlooks the Ionian Sea. It is an open-air venue. Tickets at https://example.com.'),
              ($1, 'fr', 'Théâtre ancien', 'Un théâtre antique avec vue sur la mer.')`, [id],
    );

    const slug = `${id}-teatro-dautore`;
    const canonical = `${siteUrl()}/place/${slug}`;
    const english = await placeMetadata(props(slug, { utm_source: "share" }));
    expect(english).toMatchObject({
      title: "Ancient Theatre · Taoleia",
      description: "The theatre overlooks the Ionian Sea. It is an open-air venue.",
      openGraph: {
        url: canonical, type: "website", locale: "en_GB", siteName: "Taoleia · That's Taormina",
        alternateLocale: ["it_IT", "fr_FR", "es_ES", "de_DE"],
        images: [{ url: `${canonical}/opengraph-image.jpg?lang=en`, width: 1200, height: 630, type: "image/jpeg", alt: "Ancient Theatre · Taoleia" }],
      },
      alternates: {
        canonical, languages: {
          en: canonical, "x-default": canonical, it: `${canonical}?lang=it`, fr: `${canonical}?lang=fr`,
          es: `${canonical}?lang=es`, de: `${canonical}?lang=de`,
        },
      },
      twitter: { card: "summary_large_image" },
    });
    expect(await placeMetadata(props(slug, { lang: "fr", utm_medium: "whatsapp" }))).toMatchObject({
      title: "Théâtre ancien · Taoleia", description: "Un théâtre antique avec vue sur la mer.",
      alternates: { canonical: `${canonical}?lang=fr` }, openGraph: { url: `${canonical}?lang=fr`, locale: "fr_FR" },
    });
    expect(await placeMetadata(props(slug, { lang: "xx" }))).toEqual(english);
    expect((await publicPlace(slug, "en"))?.card).toMatchObject({ prices: "€12", reservable: false });

    expect(publicSlug(id, "Teàtro d’Autore")).toBe(slug);
    await expect(PlacePage(props(`${id}-old-name`, { lang: "fr", utm_source: "share" })))
      .rejects.toMatchObject({ digest: `NEXT_REDIRECT;replace;/place/${slug}?lang=fr;308;` });
  });

  it("uses the same publication rules for pages, images and the sitemap", async () => {
    const [{ id: hidden }] = await query<{ id: number }>(
      "INSERT INTO activities (name, email, published) VALUES ('Hidden venue', '', false) RETURNING id",
    );
    const [{ id: itinerary }] = await query<{ id: number }>(
      "INSERT INTO itineraries (title, description, published) VALUES ('Riviera walk', 'A day beside the sea.', true) RETURNING id",
    );
    const events = await query<{ id: number }>(
      `INSERT INTO taormina_events (title, category, published, starts_at, activity_id, translations)
       VALUES ('Notte jazz', 'music', true, now() + interval '2 days', $1,
               '{"en":{"title":"Jazz Night","description":"An evening of live jazz."}}'),
              ('Past event', 'music', true, now() - interval '1 day', null, '{}'),
              ('Draft event', 'music', false, now() + interval '2 days', null, '{}')
       RETURNING id`, [hidden],
    );
    const hiddenSlug = `${hidden}-hidden-venue`;
    const itinerarySlug = `${itinerary}-riviera-walk`;
    const eventSlug = `${events[0].id}-notte-jazz`;
    const robots = { index: false, follow: false };
    await expect(PlacePage(props(hiddenSlug))).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect(await placeMetadata(props(hiddenSlug))).toEqual({ robots });
    const response = await placeImage(new Request(`${siteUrl()}/place/${hiddenSlug}/opengraph-image.jpg`), props(hiddenSlug));
    expect(response.status).toBe(404);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(await itineraryMetadata(props(itinerarySlug))).toMatchObject({ title: "Riviera walk · Taoleia" });
    expect(await eventMetadata(props(eventSlug))).toMatchObject({
      title: "Jazz Night · Taoleia", description: "An evening of live jazz.",
      openGraph: { url: `${siteUrl()}/event/${eventSlug}` },
    });
    expect((await publicEvent(eventSlug, "en"))?.event.activity_id).toBeNull();
    expect(await eventMetadata(props(String(events[1].id)))).toEqual({ robots });
    expect(await eventMetadata(props(String(events[2].id)))).toEqual({ robots });

    const entries = await publicSitemap();
    expect(entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ url: `${siteUrl()}/itinerary/${itinerarySlug}` }),
      expect.objectContaining({
        url: `${siteUrl()}/event/${eventSlug}`, alternates: { languages: expect.objectContaining({ de: `${siteUrl()}/event/${eventSlug}?lang=de` }) },
      }),
    ]));
    expect(entries.map(({ url }) => url)).not.toContain(`${siteUrl()}/place/${hiddenSlug}`);
    expect(entries.map(({ url }) => url)).not.toContain(`${siteUrl()}/event/${events[1].id}-past-event`);
  });
});

describe("social description", () => {
  it("removes markup, links, phone numbers and emails", () => {
    expect(socialDescription("<p>Sea views from the terrace.</p> https://example.com www.example.org +39 (0942) 123456 info@example.org"))
      .toBe("Sea views from the terrace.");
    expect(socialDescription("Book at [the box office](https://example.com). Visit example.it for details."))
      .toBe("Book at the box office. Visit for details.");
  });

  it("limits the preview to two sentences and 160 characters", () => {
    expect(socialDescription("One sentence. Two sentences. A third sentence.")).toBe("One sentence. Two sentences.");
    const long = socialDescription("É".repeat(240));
    expect(Array.from(long)).toHaveLength(160);
    expect(long.endsWith("…")).toBe(true);
  });
});
