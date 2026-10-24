import { useEffect, useState } from "react";

import type { ActivityLevel } from "@/api/types";
import { parseNumber } from "@/lib/forms";

export const ACTIVITY_OPTIONS: { value: ActivityLevel; title: string; description: string }[] = [
  { value: "sedentary", title: "Mostly sitting", description: "Desk job, little or no exercise" },
  { value: "light", title: "Lightly active", description: "Light exercise or walks 1–3 days a week" },
  { value: "moderate", title: "Moderately active", description: "Exercise 3–5 days a week, or a job on your feet" },
  { value: "active", title: "Very active", description: "Hard exercise 6–7 days a week" },
  { value: "very_active", title: "Extremely active", description: "Physical job plus daily training" },
];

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

export const paceLabel = (kg: number) => `${kg} kg per week`;

/** Validation for step 1; returns a message per invalid field. */
export function validateAboutYou(v: { sex: string | null; birthDate: string; height: string; weight: string }) {
  const errors: Record<string, string> = {};
  if (!v.sex) errors.sex = "Choose one";
  const age = v.birthDate ? ageOn(v.birthDate) : NaN;
  if (!(age >= 18)) errors.birthDate = "You need to be 18 or older to use this plan";
  if (age > 110) errors.birthDate = "Please check your birth date";
  const h = parseNumber(v.height);
  if (h === undefined || Number.isNaN(h) || h < 100 || h > 250) errors.height = "Enter your height in cm (100–250)";
  const w = parseNumber(v.weight);
  if (w === undefined || Number.isNaN(w) || w < 30 || w > 400) errors.weight = "Enter your weight in kg (30–400)";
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
