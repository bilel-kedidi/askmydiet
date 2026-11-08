import { t } from "@/i18n";
import type { CurrentFast, Dashboard, UnitSystem } from "@/api/types";
import { goalMs, protocolLabel, startMs, whenLabel } from "@/lib/fasting";
import { formatVolume, waterPresets } from "@/lib/units";

/**
 * Everything a home-screen widget shows, already worded in the user's language. The app publishes it whenever the data
 * changes; the widgets (SwiftUI on iOS, a headless task on Android) only draw it. Times are epoch milliseconds so the iOS
 * widget can run a live countdown without the app.
 */
export type WidgetSnapshot = {
  signedIn: boolean;
  units: UnitSystem;
  kcal: { consumed: number; target: number | null };
  water: { ml: number; target: number | null; text: string };
  fast: { label: string; startedAt: number; goalAt: number; endsAt: string } | null;
  presets: { label: string; ml: number }[];
  labels: { fasting: string; idle: string; goalReached: string; calories: string; water: string; logMeal: string; start: string; kcal: string };
  updatedAt: number;
};

export const SIGNED_OUT = (units: UnitSystem = "metric"): WidgetSnapshot => ({ ...labelsFor(units, false), kcal: { consumed: 0, target: null }, water: { ml: 0, target: null, text: "" }, fast: null });

function labelsFor(units: UnitSystem, signedIn: boolean) {
  return {
    signedIn,
    units,
    presets: waterPresets(units),
    labels: { fasting: t("fasting.cardTitle"), idle: t("fasting.idle"), goalReached: t("fasting.goalReached"), calories: t("screens.today.calories"), water: t("screens.today.water"), logMeal: t("screens.today.logMeal"), start: t("fasting.start"), kcal: t("screens.kcal") },
    updatedAt: Date.now(),
  };
}

export function buildSnapshot(dash: Dashboard, current: CurrentFast | undefined, units: UnitSystem): WidgetSnapshot {
  const fast = current?.fast;
  return {
    ...labelsFor(units, true),
    kcal: { consumed: dash.calories.consumed, target: dash.calories.target },
    water: { ml: dash.water.consumed_ml, target: dash.water.target_ml, text: `${formatVolume(dash.water.consumed_ml, units)}${dash.water.target_ml ? ` / ${formatVolume(dash.water.target_ml, units)}` : ""}` },
    fast: fast ? { label: protocolLabel(fast.protocol, fast.target_hours), startedAt: startMs(fast), goalAt: goalMs(fast), endsAt: t("fasting.endsAt", { when: whenLabel(fast.goal_at) }) } : null,
  };
}

/** "2:36" left until the goal, or null once it is reached. Minute resolution: Android widgets can't tick every second. */
export function hoursLeft(goalAt: number, now: number = Date.now()): string | null {
  const m = Math.ceil((goalAt - now) / 60000);
  if (m <= 0) return null;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}
