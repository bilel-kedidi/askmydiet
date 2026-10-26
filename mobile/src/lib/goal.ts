import { useEffect, useState } from "react";

import type { ActivityLevel, GoalType } from "@/api/types";
import i18n, { t } from "@/i18n";

export const ACTIVITY_OPTIONS: { value: ActivityLevel; title: string; description: string; icon: string }[] = (
  [["sedentary", "laptop-outline"], ["light", "walk-outline"], ["moderate", "bicycle-outline"], ["active", "barbell-outline"], ["very_active", "flame-outline"]] as const
).map(([value, icon]) => ({
  value, icon,
  get title() { return t(`lib.activity.${value}.title`); },
  get description() { return t(`lib.activity.${value}.description`); },
}));

export const GOAL_OPTIONS: { value: GoalType; icon: string; title: string; description: string }[] = (
  [["lose", "trending-down-outline"], ["maintain", "swap-horizontal-outline"], ["gain", "trending-up-outline"]] as const
).map(([value, icon]) => ({
  value, icon,
  get title() { return t(`lib.goalOption.${value}.title`); },
  get description() { return t(`lib.goalOption.${value}.description`); },
}));

/** "Lose" / "Gain" / "Maintain", for sentences. */
export const goalVerb = (g: GoalType | null | undefined) => t(`lib.verb.${g === "gain" ? "gain" : g === "maintain" ? "maintain" : "lose"}`);

/** "Lose 85 kg → 75 kg" style label, for settings. */
export function describeGoal(g: GoalType | null | undefined, from: string, to: string): string {
  if (g === "maintain") return t("lib.maintainFrom", { from });
  return t("lib.describeGoal", { verb: goalVerb(g), from, to });
}

export function ageOn(birthISO: string, today: Date = new Date()): number {
  const [y, m, d] = birthISO.split("-").map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
}

export function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: "numeric" });
}

export function formatWeeks(weeks: number | null): string {
  if (weeks == null) return "";
  if (weeks < 9) return t("lib.weeks", { count: weeks });
  const months = Math.round(weeks / 4.345);
  return t("lib.aboutMonths", { count: months });
}


/** Validation for step 1 (values already converted to cm / kg); returns a message per invalid field. */
export function validateAboutYou(v: { sex: string | null; birthDate: string; heightCm: number | undefined; weightKg: number | undefined }) {
  const errors: Record<string, string> = {};
  if (!v.sex) errors.sex = t("lib.errors.chooseOne");
  const age = v.birthDate ? ageOn(v.birthDate) : NaN;
  if (!(age >= 18)) errors.birthDate = t("lib.errors.ageMin");
  if (age > 110) errors.birthDate = t("lib.errors.birthCheck");
  if (v.heightCm === undefined || Number.isNaN(v.heightCm) || v.heightCm < 100 || v.heightCm > 250) errors.height = t("lib.errors.height");
  if (v.weightKg === undefined || Number.isNaN(v.weightKg) || v.weightKg < 30 || v.weightKg > 400) errors.weight = t("lib.errors.weight");
  return errors;
}

export function useDebounced<T>(value: T, ms = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}
