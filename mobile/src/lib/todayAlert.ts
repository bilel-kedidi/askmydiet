import type { Dashboard } from "@/api/types";

/**
 * The one card that needs attention most, if any: eating very little comes first, then a week over budget, a suggested
 * activity level, a streak badge reached today, and last a Premium pitch.
 */
export function pickAlert(d: Dashboard, isToday: boolean, hasSuggestion: boolean): "lowIntake" | "budget" | "activity" | "milestone" | "upsell" | null {
  if (!isToday) return null;
  if (d.low_intake_yesterday) return "lowIntake";
  if (d.weekly_budget && d.weekly_budget.status !== "on_track") return "budget";
  if (hasSuggestion) return "activity";
  if (d.streak_milestone && d.streak_days === d.streak_milestone) return "milestone";
  return "upsell";
}
