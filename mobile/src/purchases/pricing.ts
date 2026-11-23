/** Months in an ISO 8601 subscription period ("P1Y" -> 12, "P1W" -> 12 / 52), or null for anything we don't price. */
export function periodMonths(period: string | null | undefined): number | null {
  switch (period) {
    case "P1W": return 12 / 52;
    case "P1M": return 1;
    case "P3M": return 3;
    case "P6M": return 6;
    case "P1Y": return 12;
    default: return null;
  }
}

type Priced = { price: number; period: string | null | undefined };

/** What a plan costs per month, so a yearly price can be compared with a monthly one. */
export function perMonth({ price, period }: Priced): number | null {
  const months = periodMonths(period);
  return months ? price / months : null;
}

/** How much cheaper `plan` is than the monthly plan, as a whole percent, or null when there is nothing to compare or no saving. */
export function savingsPercent(plan: Priced, all: Priced[]): number | null {
  const monthly = all.find((p) => p.period === "P1M");
  const own = perMonth(plan);
  if (!monthly || own === null || plan.period === "P1M") return null;
  const pct = Math.round((1 - own / monthly.price) * 100);
  return pct > 0 ? pct : null;
}
