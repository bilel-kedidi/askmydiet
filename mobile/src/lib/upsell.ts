import type { Dashboard, Subscription } from "@/api/types";

export type Upsell = { key: string; kind: "streak"; days: number } | { key: string; kind: "progress"; pct: number };

const PROGRESS_STEPS = [75, 50, 25];

/**
 * A moment worth showing the Premium pitch: the user just hit a streak badge or a share of their weight goal. Only for
 * free users who can upgrade, never in wellbeing mode, and never again for a moment they already dismissed.
 */
export function upsellMoment(d: Dashboard, sub: Subscription | undefined, dismissed: ReadonlySet<string>): Upsell | null {
  if (!sub || sub.premium || !sub.upgrade_available || d.wellbeing_mode) return null;

  const candidates: Upsell[] = [];
  if (d.streak_milestone) candidates.push({ key: `streak-${d.streak_milestone}`, kind: "streak", days: d.streak_milestone });
  const step = PROGRESS_STEPS.find((s) => (d.weight.progress_pct ?? 0) >= s);
  if (step) candidates.push({ key: `progress-${step}`, kind: "progress", pct: step });
  return candidates.find((c) => !dismissed.has(c.key)) ?? null;
}
