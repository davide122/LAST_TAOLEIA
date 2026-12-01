/**
 * Time windows in Taormina's local time ("tonight", "this weekend"...), as UTC
 * instants for database queries. Correct across daylight-saving changes:
 * local midnight is resolved through the Europe/Rome offset of that very day.
 * Pure: unit tested.
 */

export const PERIODS = ["now", "tonight", "today", "tomorrow", "weekend", "next_7_days"] as const;
export type Period = (typeof PERIODS)[number];

const ZONE = "Europe/Rome";

/** Rome calendar date (Y, M, D) and weekday (0 = Sunday) of an instant. */
function romeParts(at: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday!);
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), weekday, hour: Number(p.hour) };
}

/** Minutes Rome is ahead of UTC at a given instant (60 in winter, 120 in summer). */
function romeOffsetMinutes(at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((x) => x.type === "timeZoneName")!.value; // "GMT+1" / "GMT+2"
  const m = name.match(/GMT([+-]\d+)(?::(\d+))?/);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 0;
}

/** The UTC instant of hh:00 local time in Rome, `dayOffset` days after the Rome date of `at`. */
export function romeTime(at: Date, dayOffset: number, hour = 0): Date {
  const { y, m, d } = romeParts(at);
  const guess = new Date(Date.UTC(y, m - 1, d + dayOffset, hour));
  // Use the offset in force at that local time (handles the DST switch days).
  return new Date(guess.getTime() - romeOffsetMinutes(guess) * 60_000);
}

export function periodWindow(period: Period, now = new Date()): { from: Date; to: Date } {
  const { weekday, hour } = romeParts(now);
  switch (period) {
    case "now":
      return { from: new Date(now.getTime() - 60 * 60_000), to: new Date(now.getTime() + 3 * 60 * 60_000) };
    case "tonight": {
      const evening = romeTime(now, 0, 18);
      return { from: hour >= 18 ? new Date(now.getTime() - 60 * 60_000) : evening, to: romeTime(now, 1, 3) };
    }
    case "today":
      return { from: now, to: romeTime(now, 1, 0) };
    case "tomorrow":
      return { from: romeTime(now, 1, 0), to: romeTime(now, 2, 0) };
    case "weekend": {
      // Friday evening to Sunday night; during the weekend, from now.
      const isWeekend = weekday === 6 || weekday === 0 || (weekday === 5 && hour >= 18);
      const daysToFriday = (5 - weekday + 7) % 7;
      const daysToMonday = ((1 - weekday + 7) % 7) || 7;
      return { from: isWeekend ? now : romeTime(now, daysToFriday, 18), to: romeTime(now, daysToMonday, 0) };
    }
    case "next_7_days":
      return { from: now, to: new Date(now.getTime() + 7 * 24 * 60 * 60_000) };
  }
}

/** "sabato 13 luglio, 21:30" in the visitor's language, Rome time. */
export function formatEventTime(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { timeZone: ZONE, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
