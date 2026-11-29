import type { UnitSystem } from "@/api/types";
import { getLocales } from "expo-localization";

import { t } from "@/i18n";
import { parseNumber } from "@/lib/forms";

// The API stores metric (kg, cm, ml); the app converts for display and input.
const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;
const ML_PER_FLOZ = 29.5735;

const trim = (n: number, digits = 1) => String(Number(n.toFixed(digits)));

export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const round1 = (n: number) => Math.round(n * 10) / 10;

export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalInches = Math.round(cm / CM_PER_IN);
  return { ft: Math.floor(totalInches / 12), inches: totalInches % 12 };
}
export const ftInToCm = (ft: number, inches: number) => round1((ft * 12 + inches) * CM_PER_IN);

/** US-style regions use imperial; everyone else metric. */
export function defaultUnits(): UnitSystem {
  try {
    const region = getLocales()[0]?.regionCode ?? new Intl.Locale(Intl.NumberFormat().resolvedOptions().locale).maximize().region;
    return region === "US" || region === "LR" || region === "MM" ? "imperial" : "metric";
  } catch {
    return "metric";
  }
}

export const weightLabel = (u: UnitSystem) => (u === "imperial" ? "lb" : "kg");

export function formatWeight(kg: number | null | undefined, u: UnitSystem): string {
  if (kg == null) return "—";
  return u === "imperial" ? `${trim(kgToLb(kg))} lb` : `${trim(kg)} kg`;
}

/** A weight in the user's unit without the unit ("74.6"). */
export const weightNumber = (kg: number, u: UnitSystem) => trim(u === "imperial" ? kgToLb(kg) : kg);

/** A signed weight change in the user's unit without the unit ("−0.5", "+1.2", "0"). */
export function weightDelta(kg: number, u: UnitSystem): string {
  const n = Number((u === "imperial" ? kgToLb(kg) : kg).toFixed(1));
  if (n === 0) return "0";
  return `${n > 0 ? "+" : "−"}${trim(Math.abs(n))}`;
}

/** Text for a weight input field. */
export function weightInput(kg: number | null | undefined, u: UnitSystem): string {
  if (kg == null) return "";
  return u === "imperial" ? trim(kgToLb(kg)) : trim(kg);
}

/** Parses a weight field in the user's unit to kg (0.1 precision). Empty -> undefined, garbage -> NaN. */
export function weightFromInput(text: string, u: UnitSystem): number | undefined {
  const n = parseNumber(text);
  if (n === undefined || Number.isNaN(n)) return n;
  return u === "imperial" ? round1(lbToKg(n)) : n;
}

export const waistLabel = (u: UnitSystem) => (u === "imperial" ? "in" : "cm");

export function formatWaist(cm: number | null | undefined, u: UnitSystem): string {
  if (cm == null) return "—";
  return u === "imperial" ? `${trim(cm / CM_PER_IN)} in` : `${trim(cm)} cm`;
}

/** Parses a waist field in the user's unit to cm (0.1 precision). Empty -> undefined, garbage -> NaN. */
export function waistFromInput(text: string, u: UnitSystem): number | undefined {
  const n = parseNumber(text);
  if (n === undefined || Number.isNaN(n)) return n;
  return u === "imperial" ? round1(n * CM_PER_IN) : n;
}

export function formatHeight(cm: number | null | undefined, u: UnitSystem): string {
  if (cm == null) return "—";
  if (u === "metric") return `${trim(cm)} cm`;
  const { ft, inches } = cmToFtIn(cm);
  return `${ft} ft ${inches} in`;
}

export function formatVolume(ml: number, u: UnitSystem): string {
  if (u === "imperial") return `${Math.round(ml / ML_PER_FLOZ)} fl oz`;
  return ml >= 1000 ? `${trim(ml / 1000, 2)} L` : `${ml} ml`;
}

/** Water quick-add buttons: label and millilitres to log. */
export function waterPresets(u: UnitSystem): { label: string; ml: number }[] {
  return u === "imperial"
    ? [{ label: "+ 8 fl oz", ml: Math.round(8 * ML_PER_FLOZ) }, { label: "+ 16 fl oz", ml: Math.round(16 * ML_PER_FLOZ) }]
    : [{ label: "+ 250 ml", ml: 250 }, { label: "+ 500 ml", ml: 500 }];
}

export const weeklyPaceLabel = (kgPerWeek: number, u: UnitSystem) => t("lib.perWeek", { weight: formatWeight(kgPerWeek, u) });
