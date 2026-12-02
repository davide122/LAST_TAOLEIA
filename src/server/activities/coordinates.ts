import "server-only";
import { query } from "../db";
import { latLngFromMapsUrl } from "./text";

/**
 * Most activities only have a short Google Maps link (maps.app.goo.gl/...), which
 * carries no coordinates, so they could not appear on the map. We follow the
 * short link once (Google hosts only, never arbitrary URLs), read the place pin
 * from the full URL and store latitude/longitude, so it never has to happen again.
 */

const SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl"]);
const GOOGLE_HOST = /(^|\.)google\.[a-z.]+$/;

export async function coordinatesFromMapsUrl(url: string): Promise<[number, number] | null> {
  const direct = latLngFromMapsUrl(url);
  if (direct) return direct;
  let current: URL;
  try {
    current = new URL(url);
  } catch {
    return null;
  }
  for (let hop = 0; hop < 3; hop++) {
    const host = current.hostname.toLowerCase();
    if (!SHORT_HOSTS.has(host) && !GOOGLE_HOST.test(host)) return null;
    if (current.protocol !== "https:") return null;
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(5_000), cache: "no-store" });
    const location = res.headers.get("location");
    if (!location) return null;
    current = new URL(location, current);
    const found = latLngFromMapsUrl(decodeURIComponent(current.toString()));
    if (found) return found;
  }
  return null;
}

let running: Promise<number> | null = null;

/** Fills coordinates for up to `limit` published activities that only have a Maps link. Returns how many were saved. */
export function fillMissingCoordinates(limit = 25): Promise<number> {
  running ??= (async () => {
    try {
      const rows = await query<{ id: number; google_maps_url: string }>(
        `SELECT id, google_maps_url FROM activities
          WHERE published AND latitude IS NULL AND NULLIF(google_maps_url, '') IS NOT NULL
          ORDER BY id LIMIT $1`, [limit],
      );
      let saved = 0;
      for (const row of rows) {
        const coords = await coordinatesFromMapsUrl(row.google_maps_url).catch(() => null);
        if (!coords) continue;
        // Only if still empty and the link did not change meanwhile.
        const updated = await query(
          `UPDATE activities SET latitude = $2, longitude = $3
            WHERE id = $1 AND latitude IS NULL AND google_maps_url = $4 RETURNING id`,
          [row.id, coords[0], coords[1], row.google_maps_url],
        );
        saved += updated.length;
      }
      return saved;
    } finally {
      running = null;
    }
  })();
  return running;
}
