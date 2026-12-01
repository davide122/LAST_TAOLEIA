const romeDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", dateStyle: "short" });

/** ISO calendar date in Taormina, independent of the server's timezone. */
export function dateInRome(now = new Date()): string {
  return romeDate.format(now);
}
