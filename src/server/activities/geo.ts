import "server-only";
import { latLngFromMapsUrl } from "./text";

// Only Google Maps hosts are followed, so a crafted URL cannot make the server
// fetch arbitrary internal or external addresses.
const ALLOWED_HOST = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.[a-z.]+)$/i;

/**
 * Coordinates for a Google Maps link. Short links (maps.app.goo.gl/…) carry no
 * coordinates, so their redirects are followed until a full URL reveals them.
 */
export async function resolveCoordinates(url: string | null | undefined): Promise<[number, number] | null> {
  if (!url?.trim()) return null;
  let current = url.trim();
  for (let hop = 0; hop < 5; hop++) {
    const direct = latLngFromMapsUrl(current);
    if (direct) return direct;

    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return null;
    }
    if (parsed.protocol !== "https:" || !ALLOWED_HOST.test(parsed.hostname)) return null;

    try {
      const res = await fetch(parsed, { redirect: "manual", signal: AbortSignal.timeout(5000) });
      const next = res.headers.get("location");
      if (!next) return null;
      current = new URL(next, parsed).toString();
    } catch {
      return null;
    }
  }
  return latLngFromMapsUrl(current);
}
