import type { GoalType, WeighIn } from "@/api/types";
import { addDays } from "@/lib/dates";

/** A maintain goal counts as on track within this many kg of the starting weight. */
export const MAINTAIN_BAND_KG = 1;
/** Above this weekly change (share of body weight) the pace is too fast to project a goal date from. */
export const SAFE_PACE_SHARE = 0.01;
/** The pace looks at the last weeks of weigh-ins only, and needs enough of them to mean anything. */
const PACE_WINDOW_DAYS = 56;
const MIN_PACE_SPAN_DAYS = 14;
const MIN_PACE_POINTS = 3;
/** Goal dates further out than this are too uncertain to show. */
const MAX_ETA_DAYS = 730;

export type WeightRange = "1m" | "3m" | "6m" | "all";
export const RANGES: WeightRange[] = ["1m", "3m", "6m", "all"];
const RANGE_DAYS: Record<WeightRange, number | null> = { "1m": 30, "3m": 90, "6m": 180, all: null };

export const dayNumber = (iso: string) => Math.round(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);

/** Weigh-ins (newest first) measured inside the range ending today. */
export function inRange(list: WeighIn[], range: WeightRange, today: string): WeighIn[] {
  const days = RANGE_DAYS[range];
  if (days == null) return list;
  const from = addDays(today, -days);
  return list.filter((w) => w.measured_on >= from);
}

/** +1 when the goal is to go up, -1 to go down, 0 to stay. */
export const goalDirection = (goal: GoalType | null | undefined) => (goal === "gain" ? 1 : goal === "lose" ? -1 : 0);

/** Change since the previous weigh-in for each entry of a newest-first list (null for the oldest). */
export const deltas = (list: WeighIn[]) => list.map((w, i) => (i + 1 < list.length ? round1(w.weight_kg - list[i + 1].weight_kg) : null));

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Least-squares slope of the recent weigh-ins, in kg per week. Null without enough data. */
export function pacePerWeek(list: WeighIn[]): number | null {
  if (list.length === 0) return null;
  const last = dayNumber(list[0].measured_on);
  const pts = list.map((w) => ({ x: dayNumber(w.measured_on), y: w.weight_kg })).filter((p) => last - p.x <= PACE_WINDOW_DAYS);
  if (pts.length < MIN_PACE_POINTS) return null;
  const xs = pts.map((p) => p.x);
  if (Math.max(...xs) - Math.min(...xs) < MIN_PACE_SPAN_DAYS) return null;

  const mx = xs.reduce((a, b) => a + b, 0) / pts.length;
  const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const sxy = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0);
  const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  return round1((sxy / sxx) * 7) || 0;
}

export type WeightTrend = {
  latest: WeighIn;
  start: number;
  change: number;
  direction: number;
  pace: number | null;
  /** Share of the way from start to goal, 0-100. Null for maintain or without a goal. */
  progressPct: number | null;
  /** Kg left to the goal (0 once reached). Null for maintain or without a goal. */
  toGo: number | null;
  /** ISO date the goal is reached at the current pace, only when that pace is steady, healthy and heading the right way. */
  eta: string | null;
  /** Maintain only: whether the latest weight is within the band around the start. */
  inBand: boolean | null;
};

/** Everything the weight screen summarizes. `list` is newest first. */
export function weightTrend(list: WeighIn[], profile: { goal_type: GoalType; start_weight_kg: number | null; target_weight_kg: number | null } | undefined, today: string): WeightTrend | null {
  const latest = list[0];
  if (!latest) return null;
  const start = profile?.start_weight_kg ?? list[list.length - 1].weight_kg;
  const direction = goalDirection(profile?.goal_type);
  const target = direction !== 0 ? profile?.target_weight_kg ?? null : null;
  const pace = pacePerWeek(list);

  let progressPct: number | null = null;
  let toGo: number | null = null;
  let eta: string | null = null;
  if (target != null && start !== target) {
    progressPct = Math.round(Math.min(100, Math.max(0, ((start - latest.weight_kg) / (start - target)) * 100)));
    toGo = round1(Math.max(0, (target - latest.weight_kg) * direction));
    const healthy = pace != null && Math.sign(pace) === direction && Math.abs(pace) <= latest.weight_kg * SAFE_PACE_SHARE;
    if (healthy && toGo > 0) {
      const days = Math.round((toGo / Math.abs(pace!)) * 7);
      if (days <= MAX_ETA_DAYS) eta = addDays(today, days);
    }
  }

  return {
    latest, start, direction, pace, progressPct, toGo, eta,
    change: round1(latest.weight_kg - start),
    inBand: direction === 0 ? Math.abs(latest.weight_kg - start) <= MAINTAIN_BAND_KG : null,
  };
}

/** "toward" when a change moves to the goal, "away" when it moves from it, "neutral" otherwise (maintain or no change). */
export function changeTone(delta: number, direction: number): "toward" | "away" | "neutral" {
  if (direction === 0 || delta === 0) return "neutral";
  return Math.sign(delta) === direction ? "toward" : "away";
}
