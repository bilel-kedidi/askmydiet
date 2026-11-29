import type { GoalType } from "@/api/types";

export type DayStatus = "empty" | "low" | "ok" | "over" | "high" | "under";

export type DayInput = { calories: number; target: number | null; goal: GoalType | null; wellbeing: boolean; lowIntakeKcal?: number };

/** Calories on target or within this margin above it still count as on target. */
export const ON_TARGET_MARGIN = 100;
/** More than this share above (or, for weight gain, below) the target is "well" off. */
export const WELL_OFF_SHARE = 0.15;

/**
 * How a day went, from the calories logged. Very low days are never shown as a success; for weight gain eating too
 * little is the problem; in wellbeing mode nothing is shown as red.
 */
export function dayStatus({ calories, target, goal, wellbeing, lowIntakeKcal = 700 }: DayInput): DayStatus {
  if (calories <= 0) return "empty";
  if (calories < lowIntakeKcal) return "low";
  if (!target) return "ok";
  if (goal === "gain") return calories < target * (1 - WELL_OFF_SHARE) ? "under" : "ok";
  if (calories <= target + ON_TARGET_MARGIN) return "ok";
  if (calories <= target * (1 + WELL_OFF_SHARE) || wellbeing) return "over";
  return "high";
}

/** How much of the pill is filled: the share of the target eaten, at most full. */
export const dayFill = (calories: number, target: number | null) => (calories <= 0 ? 0 : !target ? 1 : Math.min(1, calories / target));

type Swatch = { bg: string; fill: string; text: string };
const LIGHT: Record<Exclude<DayStatus, "empty">, Swatch> = {
  ok: { bg: "#EAF3DE", fill: "#97C459", text: "#173404" },
  over: { bg: "#FAEEDA", fill: "#EF9F27", text: "#412402" },
  under: { bg: "#FAEEDA", fill: "#EF9F27", text: "#412402" },
  high: { bg: "#FCEBEB", fill: "#F09595", text: "#501313" },
  low: { bg: "#F1EFE8", fill: "#B4B2A9", text: "#2C2C2A" },
};
const DARK: typeof LIGHT = {
  ok: { bg: "#1F2B14", fill: "#4F7A1E", text: "#EAF3DE" },
  over: { bg: "#33240E", fill: "#A86A12", text: "#FAEEDA" },
  under: { bg: "#33240E", fill: "#A86A12", text: "#FAEEDA" },
  high: { bg: "#3A1717", fill: "#B54646", text: "#FCEBEB" },
  low: { bg: "#262624", fill: "#5F5E5A", text: "#F1EFE8" },
};
/** Today while still on target: a lighter green, because the day isn't over. */
const IN_PROGRESS = { light: "#C0DD97", dark: "#3B6D11" };

export function daySwatch(status: DayStatus, dark: boolean, inProgress = false): Swatch | null {
  if (status === "empty") return null;
  const s = (dark ? DARK : LIGHT)[status];
  return inProgress && status === "ok" ? { ...s, fill: dark ? IN_PROGRESS.dark : IN_PROGRESS.light } : s;
}
