import { api } from "@/api/client";
import { runHealthSync, syncWindowStart } from "@/health/sync";
import type { HealthProvider } from "@/health/types";

jest.mock("@/api/client", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock };

const counts = (created = 0) => ({ created, updated: 0, skipped: 0, invalid: 0 });
const fakeProvider = (over: Partial<HealthProvider> = {}): HealthProvider => ({
  source: "health_connect", label: "Health Connect",
  availability: async () => "available", hasPermissions: async () => true, requestPermissions: async () => true,
  readWeights: jest.fn(async () => []), readWorkouts: jest.fn(async () => []), readDays: jest.fn(async () => []),
  writeWeight: jest.fn(async () => {}), openSettings: jest.fn(), ...over,
});

beforeEach(() => {
  mockApi.get.mockReset().mockResolvedValue({ data: [] });
  mockApi.post.mockReset().mockResolvedValue({ weights: counts(), workouts: counts(), activity: counts(), errors: [] });
});

describe("syncWindowStart", () => {
  const now = new Date("2026-10-25T12:00:00Z");
  it("reads 30 days on the first sync", () => expect(syncWindowStart(null, now).toISOString()).toBe("2026-09-25T12:00:00.000Z"));
  it("re-reads 3 days before the last sync", () => expect(syncWindowStart("2026-10-24T12:00:00Z", now).toISOString()).toBe("2026-10-21T12:00:00.000Z"));
  it("never goes back further than 30 days", () => expect(syncWindowStart("2026-01-01T00:00:00Z", now).toISOString()).toBe("2026-09-25T12:00:00.000Z"));
});

describe("runHealthSync", () => {
  it("uploads what the provider read, in the API's field names", async () => {
    const provider = fakeProvider({
      readWeights: jest.fn(async () => [{ externalId: "w1", measuredAt: "2026-10-20T07:00:00Z", weightKg: 82.4 }]),
      readWorkouts: jest.fn(async () => [{ externalId: "x1", workoutType: "Running", startedAt: "2026-10-20T07:00:00Z", durationMin: 35, caloriesBurned: 300 }]),
      readDays: jest.fn(async () => [{ date: "2026-10-20", steps: 8421, activeKcal: 410 }]),
    });
    mockApi.post.mockResolvedValueOnce({ weights: counts(1), workouts: counts(1), activity: counts(1), errors: [] });

    const summary = await runHealthSync(provider, { now: new Date("2026-10-25T12:00:00Z") });

    expect(mockApi.post).toHaveBeenCalledWith("/health/sync", {
      weights: [{ external_id: "w1", measured_at: "2026-10-20T07:00:00Z", weight_kg: 82.4 }],
      workouts: [{ external_id: "x1", workout_type: "Running", started_at: "2026-10-20T07:00:00Z", duration_min: 35, calories_burned: 300 }],
      activity: [{ date: "2026-10-20", steps: 8421, active_kcal: 410 }],
    });
    expect(summary).toMatchObject({ weights: { created: 1 }, workouts: { created: 1 }, activity: { created: 1 }, exported: 0 });
  });

  it("splits large lists into batches of 500 and adds up the counts", async () => {
    const days = Array.from({ length: 1100 }, (_, i) => ({ date: `2025-01-${i}`, steps: 1, activeKcal: null }));
    mockApi.post.mockResolvedValue({ weights: counts(), workouts: counts(), activity: counts(1), errors: ["x"] });

    const summary = await runHealthSync(fakeProvider({ readDays: jest.fn(async () => days) }));

    expect(mockApi.post).toHaveBeenCalledTimes(3);
    expect(mockApi.post.mock.calls.map((c) => c[1].activity.length)).toEqual([500, 500, 100]);
    expect(summary.activity.created).toBe(3);
    expect(summary.errors).toEqual(["x", "x", "x"]);
  });

  it("writes manual weigh-ins back and reports only the successful ones as exported", async () => {
    mockApi.get.mockResolvedValue({ data: [{ id: "a", measured_on: "2026-10-20", weight_kg: 83 }, { id: "b", measured_on: "2026-10-21", weight_kg: 82.5 }] });
    const writeWeight = jest.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));

    const summary = await runHealthSync(fakeProvider({ writeWeight }));

    expect(writeWeight).toHaveBeenCalledTimes(2);
    expect(writeWeight.mock.calls[0][0]).toBe(83);
    expect(mockApi.post).toHaveBeenLastCalledWith("/health/exported", { ids: ["a"] });
    expect(summary.exported).toBe(1);
  });

  it("does not call the exported endpoint when nothing was written", async () => {
    await runHealthSync(fakeProvider());
    expect(mockApi.post.mock.calls.some((c) => c[0] === "/health/exported")).toBe(false);
  });
});
