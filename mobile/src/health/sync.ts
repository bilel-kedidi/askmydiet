import { api } from "@/api/client";
import type { SyncCounts, SyncResponse } from "@/api/types";
import type { HealthProvider } from "./types";

const DAY_MS = 86_400_000;
const FIRST_SYNC_DAYS = 30; // Health Connect only lets a new app read the previous 30 days by default
const OVERLAP_DAYS = 3; // re-read a few days each time so corrections to recent data are picked up
const CHUNK = 500; // the server's per-list limit

export type SyncSummary = { weights: SyncCounts; workouts: SyncCounts; activity: SyncCounts; exported: number; errors: string[] };

const zero = (): SyncCounts => ({ created: 0, updated: 0, skipped: 0, invalid: 0 });
const add = (a: SyncCounts, b: SyncCounts): SyncCounts => ({
  created: a.created + b.created, updated: a.updated + b.updated, skipped: a.skipped + b.skipped, invalid: a.invalid + b.invalid,
});

const chunks = <T,>(items: T[]): T[][] => (items.length ? Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) => items.slice(i * CHUNK, (i + 1) * CHUNK)) : []);

/** How far back to read: 30 days the first time, otherwise from just before the last sync (never beyond 30 days). */
export function syncWindowStart(lastSyncedAt: string | null | undefined, now: Date): Date {
  const earliest = now.getTime() - FIRST_SYNC_DAYS * DAY_MS;
  if (!lastSyncedAt) return new Date(earliest);
  return new Date(Math.max(new Date(lastSyncedAt).getTime() - OVERLAP_DAYS * DAY_MS, earliest));
}

/** Reads from the platform, uploads to the API, then writes the user's manual weigh-ins back to the platform. */
export async function runHealthSync(provider: HealthProvider, opts: { lastSyncedAt?: string | null; now?: Date } = {}): Promise<SyncSummary> {
  const now = opts.now ?? new Date();
  const since = syncWindowStart(opts.lastSyncedAt, now);
  const [weights, workouts, days] = await Promise.all([provider.readWeights(since), provider.readWorkouts(since), provider.readDays(since)]);

  const payload = {
    weights: weights.map((w) => ({ external_id: w.externalId, measured_at: w.measuredAt, weight_kg: w.weightKg })),
    workouts: workouts.map((w) => ({ external_id: w.externalId, workout_type: w.workoutType, started_at: w.startedAt, duration_min: w.durationMin, calories_burned: w.caloriesBurned })),
    activity: days.map((d) => ({ date: d.date, steps: d.steps, active_kcal: d.activeKcal })),
  };

  const summary: SyncSummary = { weights: zero(), workouts: zero(), activity: zero(), exported: 0, errors: [] };
  const batches = Math.max(chunks(payload.weights).length, chunks(payload.workouts).length, chunks(payload.activity).length, 1);
  for (let i = 0; i < batches; i++) {
    const res = await api.post<SyncResponse>("/health/sync", {
      weights: chunks(payload.weights)[i] ?? [], workouts: chunks(payload.workouts)[i] ?? [], activity: chunks(payload.activity)[i] ?? [],
    });
    summary.weights = add(summary.weights, res.weights);
    summary.workouts = add(summary.workouts, res.workouts);
    summary.activity = add(summary.activity, res.activity);
    summary.errors.push(...res.errors);
  }

  summary.exported = await exportWeights(provider);
  return summary;
}

/** Writes manual weigh-ins that are not yet in the platform, and tells the API only about the ones that succeeded. */
export async function exportWeights(provider: HealthProvider): Promise<number> {
  const { data } = await api.get<{ data: { id: string; measured_on: string; weight_kg: number }[] }>("/health/pending_exports");
  const done: string[] = [];
  for (const w of data) {
    try {
      const [y, m, d] = w.measured_on.split("-").map(Number);
      await provider.writeWeight(w.weight_kg, new Date(y, m - 1, d, 8, 0)); // a weigh-in has a day, not a time; use the morning
      done.push(w.id);
    } catch {
      // leave it pending; it will be retried on the next sync
    }
  }
  if (done.length) await api.post("/health/exported", { ids: done });
  return done.length;
}
