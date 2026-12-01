const romeDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", dateStyle: "short" });

/** ISO calendar date in Taormina, independent of the server's timezone. */
export function dateInRome(now = new Date()): string {
  return romeDate.format(now);
}

export function annualCoverageEnd(start: string): string {
  const end = new Date(start);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
