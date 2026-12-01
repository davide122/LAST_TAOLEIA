export const FULL_WEIGHT_MONTHLY_CENTS = 30_000;

export type DatedPayment = {
  amount_cents: number;
  period_start: string;
  period_end: string;
};

/**
 * Covers inclusive ISO calendar dates. Prorate partial months by the number
 * of days in their respective calendar months. Sum the monthly EUR amounts
 * before applying a square root and capping the weight at €300/month.
 */
export function sponsorshipWeight(payments: readonly DatedPayment[], today: string): number {
  let monthlyCents = 0;
  for (const payment of payments) {
    if (payment.period_start <= today && today <= payment.period_end) {
      // At least one month: a payment entered for a few days must not be inflated
      // into a huge monthly rate (10 EUR for one day would otherwise count as 300 EUR/month).
      monthlyCents += payment.amount_cents / Math.max(1, coveredMonths(payment.period_start, payment.period_end));
    }
  }
  return Math.min(1, Math.sqrt(monthlyCents / FULL_WEIGHT_MONTHLY_CENTS));
}

function coveredMonths(start: string, end: string): number {
  const first = new Date(start);
  const last = new Date(end);
  const monthsApart = (last.getUTCFullYear() - first.getUTCFullYear()) * 12 + last.getUTCMonth() - first.getUTCMonth();
  const firstDay = first.getUTCDate();
  const lastDay = last.getUTCDate();
  const firstMonthDays = daysInMonth(first);
  if (monthsApart === 0) return (lastDay - firstDay + 1) / firstMonthDays;
  return (firstMonthDays - firstDay + 1) / firstMonthDays + monthsApart - 1 + lastDay / daysInMonth(last);
}

function daysInMonth(date: Date): number {
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return end.getUTCDate();
}
