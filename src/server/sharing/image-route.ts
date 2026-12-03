import { publicLanguage, publicPath, type PublicKind } from "@/lib/public-links";
import type { SocialCard } from "@/lib/social-metadata";
import { publicEvent, publicItinerary, publicPlace } from "./public-pages";
import { jpegResponse, renderSocialImage } from "./social-image";

const load = { place: publicPlace, itinerary: publicItinerary, event: publicEvent };

function missingImage() {
  return new Response(null, { status: 404, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
}

export function socialImageRoute(kind: PublicKind) {
  return async (request: Request, { params }: { params: Promise<{ slug: string }> }) => {
    const { slug } = await params;
    const url = new URL(request.url);
    const lang = publicLanguage(url.searchParams.get("lang"));
    const result = await load[kind](slug, lang);
    if (!result) return missingImage();
    const social: SocialCard = result.social;
    if (social.slug !== slug) {
      url.pathname = `${publicPath(kind, social.slug)}/opengraph-image.jpg`;
      url.search = `?lang=${lang}`;
      return Response.redirect(url, 308);
    }
    // A cached event preview must expire by the start time, just like its public page.
    if ("event" in result) {
      const image = await renderSocialImage(social);
      const remaining = result.event.starts_at.getTime() - Date.now();
      if (remaining <= 0) return missingImage();
      return jpegResponse(image, Math.min(3600, Math.floor(remaining / 7000)));
    }
    return jpegResponse(await renderSocialImage(social));
  };
}
