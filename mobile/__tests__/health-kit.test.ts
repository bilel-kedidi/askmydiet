import { createHealthKitProvider } from "@/health/healthKit";

function fakeHk() {
  return {
    AuthorizationRequestStatus: { unknown: 0, shouldRequest: 1, unnecessary: 2 },
    WorkoutActivityType: { 13: "cycling", 37: "running", 50: "traditionalStrengthTraining" } as Record<number, string>,
    isHealthDataAvailableAsync: jest.fn(async () => true),
    getRequestStatusForAuthorization: jest.fn(async () => 2),
    requestAuthorization: jest.fn(async () => true),
    queryQuantitySamples: jest.fn(),
    queryWorkoutSamples: jest.fn(),
    queryStatisticsCollectionForQuantity: jest.fn(),
    saveQuantitySample: jest.fn(async () => ({})),
  };
}
const provider = (hk: ReturnType<typeof fakeHk>, bundle?: string) => createHealthKitProvider(hk as never, bundle);
const since = new Date(2026, 9, 1, 12, 0);

describe("availability and permissions", () => {
  it("is available when HealthKit is", async () => {
    const hk = fakeHk();
    expect(await provider(hk).availability()).toBe("available");
    hk.isHealthDataAvailableAsync.mockResolvedValue(false);
    expect(await provider(hk).availability()).toBe("unavailable");
  });

  it("asks for read steps, energy, weight and workouts, and to write weight only", async () => {
    const hk = fakeHk();
    await provider(hk).requestPermissions();
    expect(hk.requestAuthorization).toHaveBeenCalledWith({
      toRead: ["HKQuantityTypeIdentifierStepCount", "HKQuantityTypeIdentifierActiveEnergyBurned", "HKQuantityTypeIdentifierBodyMass", "HKWorkoutTypeIdentifier"],
      toShare: ["HKQuantityTypeIdentifierBodyMass"],
    });
  });

  it("knows the user was already asked when no further request is needed", async () => {
    const hk = fakeHk();
    expect(await provider(hk).hasPermissions()).toBe(true);
    hk.getRequestStatusForAuthorization.mockResolvedValue(1);
    expect(await provider(hk).hasPermissions()).toBe(false);
  });
});

describe("reading", () => {
  it("reads weights in kg, skipping this app's own samples", async () => {
    const hk = fakeHk();
    hk.queryQuantitySamples.mockResolvedValue([
      { uuid: "a", startDate: new Date("2026-10-20T07:00:00Z"), quantity: 82.44, sourceRevision: { source: { bundleIdentifier: "com.scale.app" } } },
      { uuid: "b", startDate: new Date("2026-10-21T07:00:00Z"), quantity: 82.0, sourceRevision: { source: { bundleIdentifier: "com.bilel.coachdiet" } } },
    ]);
    expect(await provider(hk, "com.bilel.coachdiet").readWeights(since)).toEqual([{ externalId: "a", measuredAt: "2026-10-20T07:00:00.000Z", weightKg: 82.4 }]);
    expect(hk.queryQuantitySamples).toHaveBeenCalledWith("HKQuantityTypeIdentifierBodyMass", expect.objectContaining({ unit: "kg", filter: { date: { startDate: since } } }));
  });

  it("turns workouts into names, minutes and calories, converting seconds and ignoring tiny ones", async () => {
    const hk = fakeHk();
    const base = { sourceRevision: { source: { bundleIdentifier: "com.apple.health" } } };
    hk.queryWorkoutSamples.mockResolvedValue([
      { ...base, uuid: "w1", workoutActivityType: 37, startDate: new Date("2026-10-20T07:00:00Z"), duration: { quantity: 2100, unit: "s" }, totalEnergyBurned: { quantity: 312.6, unit: "kcal" } },
      { ...base, uuid: "w2", workoutActivityType: 50, startDate: new Date("2026-10-20T18:00:00Z"), duration: { quantity: 45, unit: "min" } },
      { ...base, uuid: "w3", workoutActivityType: 37, startDate: new Date("2026-10-20T20:00:00Z"), duration: { quantity: 20, unit: "s" } },
      { sourceRevision: { source: { bundleIdentifier: "com.bilel.coachdiet" } }, uuid: "w4", workoutActivityType: 13, startDate: new Date(), duration: { quantity: 3600, unit: "s" } },
    ]);
    expect(await provider(hk, "com.bilel.coachdiet").readWorkouts(since)).toEqual([
      { externalId: "w1", workoutType: "Running", startedAt: "2026-10-20T07:00:00.000Z", durationMin: 35, caloriesBurned: 313 },
      { externalId: "w2", workoutType: "Traditional Strength Training", startedAt: "2026-10-20T18:00:00.000Z", durationMin: 45, caloriesBurned: null },
    ]);
  });

  it("builds local-day steps and active energy from statistics collections", async () => {
    const hk = fakeHk();
    hk.queryStatisticsCollectionForQuantity
      .mockResolvedValueOnce([{ startDate: new Date(2026, 9, 20), sumQuantity: { quantity: 8421.2 } }, { startDate: new Date(2026, 9, 21), sumQuantity: undefined }])
      .mockResolvedValueOnce([{ startDate: new Date(2026, 9, 20), sumQuantity: { quantity: 410.4 } }, { startDate: new Date(2026, 9, 22), sumQuantity: { quantity: 90 } }]);

    expect(await provider(hk).readDays(since)).toEqual([
      { date: "2026-10-20", steps: 8421, activeKcal: 410 },
      { date: "2026-10-21", steps: 0, activeKcal: null },
      { date: "2026-10-22", steps: 0, activeKcal: 90 },
    ]);
    const [type, stats, anchor, interval] = hk.queryStatisticsCollectionForQuantity.mock.calls[0];
    expect([type, stats, interval]).toEqual(["HKQuantityTypeIdentifierStepCount", ["cumulativeSum"], { day: 1 }]);
    expect(anchor).toEqual(new Date(2026, 9, 1)); // midnight at or before the start
  });
});

describe("writing", () => {
  it("saves a weight in kilograms", async () => {
    const hk = fakeHk();
    const at = new Date("2026-10-21T08:00:00Z");
    await provider(hk).writeWeight(81.5, at);
    expect(hk.saveQuantitySample).toHaveBeenCalledWith("HKQuantityTypeIdentifierBodyMass", "kg", 81.5, at, at);
  });
});
