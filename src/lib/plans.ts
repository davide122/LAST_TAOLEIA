/**
 * The packages an activity can buy, from the commercial price list
 * ("Taoleia - attività da contattare.xlsx", sheet "Listino").
 * Change prices here only: the backoffice reads them from this file.
 */

export type PlanId = "base" | "plus" | "partner" | "qr_hotel";

export type Plan = {
  id: PlanId;
  /** Stored in activity_payments.plan and shown to the partner. */
  label: string;
  summary: string;
  /** Full list price for the whole period, in cents. */
  listCents: number;
  /** How the price is quoted, for the staff. */
  quote: string;
  /** Length of the period it covers. */
  months: number;
};

export const PLANS: readonly Plan[] = [
  { id: "base", label: "Base", summary: "Scheda in 5 lingue, foto, mappa, statistiche", listCents: 340_00, quote: "340 € a stagione", months: 7 },
  { id: "plus", label: "Plus", summary: "Base + precedenza nei suggerimenti, offerte, report mensile", listCents: 665_00, quote: "95 € al mese × 7 mesi", months: 7 },
  { id: "partner", label: "Partner", summary: "Plus + prenotazioni dalla chat, audioguida, massima visibilità", listCents: 1925_00, quote: "275 € al mese × 7 mesi", months: 7 },
  { id: "qr_hotel", label: "QR Hotel", summary: "Concierge per gli ospiti con QR in camera e statistiche", listCents: 490_00, quote: "490 € all’anno", months: 12 },
];

/** Discount for the first partners who join ("Founders"). */
export const FOUNDERS_DISCOUNT = 0.5;

export function planByLabel(label: string | null | undefined): Plan | undefined {
  const key = (label ?? "").trim().toLowerCase();
  return PLANS.find((plan) => plan.label.toLowerCase() === key || plan.id === key);
}

/** Last day covered by a plan bought on `start` (YYYY-MM-DD): start + months - 1 day. */
export function planPeriodEnd(start: string, months: number): string {
  const end = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(end.getTime())) return start;
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  // Keep the same day of month when it exists (31 Jan + 1 month -> 28/29 Feb).
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}

export function formatEuro(cents: number): string {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}

/** "150,00" / "150.5" / "150" -> cents, or null if not a valid amount. */
export function parseEuroCents(amount: string): number | null {
  const match = /^\s*(\d{1,8})(?:[.,](\d{1,2}))?\s*$/.exec(amount);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
