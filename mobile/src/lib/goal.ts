import { useEffect, useState } from "react";

import type { ActivityLevel, GoalType } from "@/api/types";

export const ACTIVITY_OPTIONS: { value: ActivityLevel; title: string; description: string; icon: string }[] = [
  { value: "sedentary", icon: "laptop-outline", title: "Mostly sitting", description: "Desk job, little or no exercise" },
  { value: "light", icon: "walk-outline", title: "Lightly active", description: "Light exercise or walks 1–3 days a week" },
  { value: "moderate", icon: "bicycle-outline", title: "Moderately active", description: "Exercise 3–5 days a week, or a job on your feet" },
  { value: "active", icon: "barbell-outline", title: "Very active", description: "Hard exercise 6–7 days a week" },
  { value: "very_active", icon: "flame-outline", title: "Extremely active", description: "Physical job plus daily training" },
];

export const GOAL_OPTIONS: { value: GoalType; icon: string; title: string; description: string }[] = [
  { value: "lose", icon: "trending-down-outline", title: "Lose weight", description: "Eat a little less than you burn, at a safe pace" },
  { value: "maintain", icon: "swap-horizontal-outline", title: "Maintain my weight", description: "Eat what you burn, to stay where you are" },
  { value: "gain", icon: "trending-up-outline", title: "Gain weight", description: "Eat a little more than you burn, slowly" },
];

/** "Lose" / "Gain" / "Maintain", for sentences. */
export const goalVerb = (g: GoalType | null | undefined) => (g === "gain" ? "Gain" : g === "maintain" ? "Maintain" : "Lose");

/** "Lose 85 kg → 75 kg" style label, for settings. */
export function describeGoal(g: GoalType | null | undefined, from: string, to: string): string {
  if (g === "maintain") return `Maintain ${from}`;
  return `${goalVerb(g)} ${from} → ${to}`;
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
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function formatWeeks(weeks: number | null): string {
  if (weeks == null) return "";
  if (weeks < 9) return `${weeks} weeks`;
  const months = Math.round(weeks / 4.345);
  return `about ${months} months`;
}


/** Validation for step 1 (values already converted to cm / kg); returns a message per invalid field. */
export function validateAboutYou(v: { sex: string | null; birthDate: string; heightCm: number | undefined; weightKg: number | undefined }) {
  const errors: Record<string, string> = {};
  if (!v.sex) errors.sex = "Choose one";
  const age = v.birthDate ? ageOn(v.birthDate) : NaN;
  if (!(age >= 18)) errors.birthDate = "You need to be 18 or older to use this plan";
  if (age > 110) errors.birthDate = "Please check your birth date";
  if (v.heightCm === undefined || Number.isNaN(v.heightCm) || v.heightCm < 100 || v.heightCm > 250) errors.height = "Enter a realistic height";
  if (v.weightKg === undefined || Number.isNaN(v.weightKg) || v.weightKg < 30 || v.weightKg > 400) errors.weight = "Enter a realistic weight";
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
