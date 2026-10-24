import type * as HC from "react-native-health-connect";

import type { Availability, HealthDay, HealthProvider, HealthWeight, HealthWorkout } from "./types";

type HealthConnectModule = typeof HC;

const DAY_MS = 86_400_000;
const MAX_SESSIONS = 100; // bounds the per-session calorie lookups on a first sync
const round1 = (n: number) => Math.round(n * 10) / 10;

const titleCase = (s: string) => s.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Local midnight at or before `d`. */
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Health Connect (Android) adapter. The module is injected so the adapter can be tested without native code;
 * `ownPackage` is this app's package name, used to skip records the app wrote itself (no echo of our own weights).
 */
export function createHealthConnectProvider(hc: HealthConnectModule, ownPackage?: string): HealthProvider {
  const exerciseNames = new Map<number, string>(Object.entries(hc.ExerciseType).map(([name, id]) => [id as number, titleCase(name)]));
  const permissions = [
    { accessType: "read", recordType: "Steps" },
    { accessType: "read", recordType: "ExerciseSession" },
    { accessType: "read", recordType: "ActiveCaloriesBurned" },
    { accessType: "read", recordType: "Weight" },
    { accessType: "write", recordType: "Weight" },
  ] as const;

  const granted = async (recordType: string, accessType: "read" | "write" = "read") => {
    const list = (await hc.getGrantedPermissions()) as { accessType?: string; recordType?: string }[];
    return list.some((p) => p.recordType === recordType && p.accessType === accessType);
  };
  const range = (from: Date, to: Date) => ({ operator: "between" as const, startTime: from.toISOString(), endTime: to.toISOString() });
  const own = (origin?: string) => !!ownPackage && origin === ownPackage;

  return {
    source: "health_connect",
    label: "Health Connect",

    async availability(): Promise<Availability> {
      const status = await hc.getSdkStatus();
      if (status === hc.SdkAvailabilityStatus.SDK_AVAILABLE) return "available";
      return status === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ? "update_required" : "unavailable";
    },

    async hasPermissions() {
      if (!(await hc.initialize())) return false;
      const list = (await hc.getGrantedPermissions()) as { accessType?: string }[];
      return list.some((p) => p.accessType === "read");
    },

    async requestPermissions() {
      if (!(await hc.initialize())) return false;
      const result = (await hc.requestPermission([...permissions])) as { accessType?: string }[];
      return result.some((p) => p.accessType === "read");
    },

    async readWeights(since): Promise<HealthWeight[]> {
      if (!(await granted("Weight"))) return [];
      const { records } = await hc.readRecords("Weight", { timeRangeFilter: range(since, new Date()), pageSize: 500 });
      return records
        .filter((r) => !own(r.metadata?.dataOrigin))
        .map((r) => ({ externalId: r.metadata?.id ?? r.time, measuredAt: r.time, weightKg: round1(r.weight.inKilograms) }));
    },

    async readWorkouts(since): Promise<HealthWorkout[]> {
      if (!(await granted("ExerciseSession"))) return [];
      const { records } = await hc.readRecords("ExerciseSession", { timeRangeFilter: range(since, new Date()), pageSize: MAX_SESSIONS });
      const canReadCalories = await granted("ActiveCaloriesBurned");
      const workouts: HealthWorkout[] = [];

      for (const r of records.filter((x) => !own(x.metadata?.dataOrigin)).slice(0, MAX_SESSIONS)) {
        const durationMin = Math.round((new Date(r.endTime).getTime() - new Date(r.startTime).getTime()) / 60_000);
        if (durationMin < 1) continue;

        let caloriesBurned: number | null = null;
        if (canReadCalories) {
          try {
            const agg = await hc.aggregateRecord({ recordType: "ActiveCaloriesBurned", timeRangeFilter: range(new Date(r.startTime), new Date(r.endTime)) });
            const kcal = agg.ACTIVE_CALORIES_TOTAL?.inKilocalories;
            caloriesBurned = kcal ? Math.round(kcal) : null;
          } catch {
            caloriesBurned = null; // calories are a nicety; never fail the workout over them
          }
        }
        workouts.push({
          externalId: r.metadata?.id ?? r.startTime,
          workoutType: r.title?.trim() || exerciseNames.get(r.exerciseType) || "Workout",
          startedAt: r.startTime, durationMin, caloriesBurned,
        });
      }
      return workouts;
    },

    async readDays(since): Promise<HealthDay[]> {
      const stepsOk = await granted("Steps");
      if (!stepsOk) return [];
      const from = startOfDay(since);
      const to = new Date(startOfDay(new Date()).getTime() + DAY_MS);
      const slicer = { period: "DAYS" as const, length: 1 };

      // Aggregation de-duplicates overlapping sources (phone and watch) the way Health Connect itself does.
      const steps = await hc.aggregateGroupByPeriod({ recordType: "Steps", timeRangeFilter: range(from, to), timeRangeSlicer: slicer });
      const days = new Map<string, HealthDay>();
      for (const s of steps) days.set(s.startTime.slice(0, 10), { date: s.startTime.slice(0, 10), steps: Math.round(s.result.COUNT_TOTAL ?? 0), activeKcal: null });

      if (await granted("ActiveCaloriesBurned")) {
        const kcal = await hc.aggregateGroupByPeriod({ recordType: "ActiveCaloriesBurned", timeRangeFilter: range(from, to), timeRangeSlicer: slicer });
        for (const k of kcal) {
          const date = k.startTime.slice(0, 10);
          const day = days.get(date) ?? { date, steps: 0, activeKcal: null };
          day.activeKcal = Math.round(k.result.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0);
          days.set(date, day);
        }
      }
      return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    },

    async writeWeight(kg, at) {
      if (!(await granted("Weight", "write"))) throw new Error("Weight write permission not granted");
      await hc.insertRecords([{ recordType: "Weight", time: at.toISOString(), weight: { value: kg, unit: "kilograms" } }]);
    },

    openSettings() {
      hc.openHealthConnectSettings();
    },
  };
}
