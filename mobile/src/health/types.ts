export type HealthSourceId = "apple_health" | "health_connect";
export type Availability = "available" | "unavailable" | "update_required";

export type HealthWeight = { externalId: string; measuredAt: string; weightKg: number };
export type HealthWorkout = { externalId: string; workoutType: string; startedAt: string; durationMin: number; caloriesBurned: number | null };
/** One local calendar day (YYYY-MM-DD) of activity. */
export type HealthDay = { date: string; steps: number; activeKcal: number | null };

/**
 * What the app needs from a health platform. One adapter per platform (Health Connect on Android, HealthKit on iOS);
 * everything above this interface (sync, screens) is platform-agnostic. Readers return [] when the user has not
 * granted that data type, so a partial grant still syncs what it can.
 */
export interface HealthProvider {
  source: HealthSourceId;
  /** User-facing name, e.g. "Health Connect". */
  label: string;
  availability(): Promise<Availability>;
  hasPermissions(): Promise<boolean>;
  /** Shows the system permission sheet. Resolves true when at least one read permission was granted. */
  requestPermissions(): Promise<boolean>;
  readWeights(since: Date): Promise<HealthWeight[]>;
  readWorkouts(since: Date): Promise<HealthWorkout[]>;
  readDays(since: Date): Promise<HealthDay[]>;
  writeWeight(kg: number, at: Date): Promise<void>;
  /** Opens the platform's own health settings, where access can be reviewed or revoked. */
  openSettings(): void;
}
