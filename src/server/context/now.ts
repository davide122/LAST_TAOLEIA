import "server-only";

/**
 * "Right now in Taormina": local time, part of the day and the weather, given
 * to the assistant on every turn so suggestions fit the moment (an aperitivo at
 * sunset, a museum when it rains) without the visitor having to say so.
 * Weather comes from Open-Meteo (free, no key) and is cached for 15 minutes;
 * if it is unavailable the assistant simply gets the time.
 */

const TAORMINA = { lat: 37.8516, lon: 15.2853 };
const WEATHER_TTL_MS = 15 * 60_000;

type Weather = { tempC: number; code: number; isDay: boolean; windKmh: number };
let cache: { at: number; weather: Weather | null } | null = null;

async function weather(): Promise<Weather | null> {
  if (cache && Date.now() - cache.at < WEATHER_TTL_MS) return cache.weather;
  let result: Weather | null = null;
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${TAORMINA.lat}&longitude=${TAORMINA.lon}` +
      `&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=Europe%2FRome`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const c = ((await res.json()) as { current?: Record<string, number> }).current;
      if (c) result = { tempC: Math.round(c.temperature_2m!), code: c.weather_code!, isDay: c.is_day === 1, windKmh: Math.round(c.wind_speed_10m!) };
    }
  } catch {
    // No weather is fine: time alone still helps.
  }
  cache = { at: Date.now(), weather: result };
  return result;
}

/** WMO weather codes, in plain English for the model. */
export function describeWeather(code: number): string {
  if (code === 0) return "clear sky";
  if (code <= 2) return "partly cloudy";
  if (code === 3) return "overcast";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "thunderstorm";
  return "variable";
}

export function partOfDay(hour: number): string {
  if (hour < 6) return "night";
  if (hour < 12) return "morning";
  if (hour < 15) return "lunchtime";
  if (hour < 19) return "afternoon";
  if (hour < 22) return "evening";
  return "late evening";
}

/** One line for the model, e.g. "Saturday 2026-07-18, 20:40 (evening). Weather: clear sky, 27°C, wind 9 km/h." */
export async function momentInTaormina(now = new Date()): Promise<string> {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Rome", weekday: "long", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour);
  const when = `${parts.weekday} ${parts.year}-${parts.month}-${parts.day}, ${parts.hour}:${parts.minute} (${partOfDay(hour)})`;
  const w = await weather();
  return w ? `${when}. Weather: ${describeWeather(w.code)}, ${w.tempC}°C, wind ${w.windKmh} km/h.` : `${when}.`;
}
