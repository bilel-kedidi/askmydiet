import { Linking } from "react-native";

import type * as HK from "@kingstinct/react-native-healthkit";

import type { Availability, HealthDay, HealthProvider, HealthWeight, HealthWorkout } from "./types";

type HealthKitModule = typeof HK;

const round1 = (n: number) => Math.round(n * 10) / 10;
const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());

const STEPS = "HKQuantityTypeIdentifierStepCount";
const ENERGY = "HKQuantityTypeIdentifierActiveEnergyBurned";
const BODY_MASS = "HKQuantityTypeIdentifierBodyMass";
const WORKOUT = "HKWorkoutTypeIdentifier";

/**
 * Apple Health (HealthKit) adapter; the module is injected so it can be tested without native code.
 *
 * HealthKit never tells an app whether *read* access was granted (a privacy feature), so `requestPermissions` only
 * reports that the request was shown; a denied type simply reads as empty. `ownBundleId` skips samples this app wrote.
 */
export function createHealthKitProvider(hk: HealthKitModule, ownBundleId?: string): HealthProvider {
  const own = (bundleId?: string) => !!ownBundleId && bundleId === ownBundleId;
  const since = (d: Date) => ({ date: { startDate: d } });

  return {
    source: "apple_health",
    label: "Apple Health",

    async availability(): Promise<Availability> {
      return (await hk.isHealthDataAvailableAsync()) ? "available" : "unavailable";
    },

    async hasPermissions() {
      // "unnecessary" means the user has already been asked for everything we need.
      const status = await hk.getRequestStatusForAuthorization({ toRead: [STEPS, ENERGY, BODY_MASS, WORKOUT], toShare: [BODY_MASS] });
      return status === hk.AuthorizationRequestStatus.unnecessary;
    },

    async requestPermissions() {
      return hk.requestAuthorization({ toRead: [STEPS, ENERGY, BODY_MASS, WORKOUT], toShare: [BODY_MASS] });
    },

    async readWeights(from): Promise<HealthWeight[]> {
      const samples = await hk.queryQuantitySamples(BODY_MASS, { limit: 500, ascending: true, unit: "kg", filter: since(from) });
      return samples
        .filter((s) => !own(s.sourceRevision?.source?.bundleIdentifier))
        .map((s) => ({ externalId: s.uuid, measuredAt: s.startDate.toISOString(), weightKg: round1(s.quantity) }));
    },

    async readWorkouts(from): Promise<HealthWorkout[]> {
      const workouts = await hk.queryWorkoutSamples({ limit: 100, ascending: true, filter: since(from) });
      const result: HealthWorkout[] = [];
      for (const w of workouts) {
        if (own(w.sourceRevision?.source?.bundleIdentifier)) continue;
        const minutes = Math.round(toMinutes(w.duration.quantity, w.duration.unit));
        if (minutes < 1) continue;
        const kcal = w.totalEnergyBurned?.quantity;
        result.push({
          externalId: w.uuid,
          workoutType: words(String(hk.WorkoutActivityType[w.workoutActivityType] ?? "Workout")),
          startedAt: w.startDate.toISOString(), durationMin: minutes, caloriesBurned: kcal ? Math.round(kcal) : null,
        });
      }
      return result;
    },

    async readDays(from): Promise<HealthDay[]> {
      const anchor = startOfDay(from);
      // Statistics queries merge overlapping sources (phone and watch) the way the Health app does.
      const steps = await hk.queryStatisticsCollectionForQuantity(STEPS, ["cumulativeSum"], anchor, { day: 1 }, { unit: "count", filter: since(from) });
      const energy = await hk.queryStatisticsCollectionForQuantity(ENERGY, ["cumulativeSum"], anchor, { day: 1 }, { unit: "kcal", filter: since(from) });

      const days = new Map<string, HealthDay>();
      for (const s of steps) {
        if (!s.startDate) continue;
        days.set(localDate(s.startDate), { date: localDate(s.startDate), steps: Math.round(s.sumQuantity?.quantity ?? 0), activeKcal: null });
      }
      for (const e of energy) {
        if (!e.startDate) continue;
        const date = localDate(e.startDate);
        const day = days.get(date) ?? { date, steps: 0, activeKcal: null };
        day.activeKcal = Math.round(e.sumQuantity?.quantity ?? 0);
        days.set(date, day);
      }
      return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    },

    async writeWeight(kg, at) {
      await hk.saveQuantitySample(BODY_MASS, "kg", kg, at, at);
    },

    openSettings() {
      void Linking.openURL("x-apple-health://");
    },
  };
}

function toMinutes(quantity: number, unit: string): number {
  if (unit === "min") return quantity;
  if (unit === "h" || unit === "hr") return quantity * 60;
  return quantity / 60; // HealthKit durations are seconds ("s") by default
}
