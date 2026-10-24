import { createHealthConnectProvider } from "@/health/healthConnect";

type Perm = { accessType: string; recordType: string };

function fakeHc(opts: { granted?: Perm[]; sdk?: number } = {}) {
  const granted = opts.granted ?? [
    { accessType: "read", recordType: "Steps" }, { accessType: "read", recordType: "ExerciseSession" },
    { accessType: "read", recordType: "ActiveCaloriesBurned" }, { accessType: "read", recordType: "Weight" }, { accessType: "write", recordType: "Weight" },
  ];
  return {
    SdkAvailabilityStatus: { SDK_UNAVAILABLE: 1, SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2, SDK_AVAILABLE: 3 },
    ExerciseType: { OTHER_WORKOUT: 0, RUNNING: 56, WEIGHTLIFTING: 80, BIKING: 8 },
    getSdkStatus: jest.fn(async () => opts.sdk ?? 3),
    initialize: jest.fn(async () => true),
    getGrantedPermissions: jest.fn(async () => granted),
    requestPermission: jest.fn(async () => granted),
    readRecords: jest.fn(),
    aggregateRecord: jest.fn(),
    aggregateGroupByPeriod: jest.fn(),
    insertRecords: jest.fn(async () => ["id"]),
    openHealthConnectSettings: jest.fn(),
  };
}
// The adapter only touches the parts of the module faked above.
const provider = (hc: ReturnType<typeof fakeHc>, pkg?: string) => createHealthConnectProvider(hc as never, pkg);

describe("availability and permissions", () => {
  it.each([[3, "available"], [2, "update_required"], [1, "unavailable"]])("maps SDK status %i to %s", async (sdk, expected) => {
    expect(await provider(fakeHc({ sdk })).availability()).toBe(expected);
  });

  it("asks for exactly the permissions the app uses", async () => {
    const hc = fakeHc();
    expect(await provider(hc).requestPermissions()).toBe(true);
    expect(hc.requestPermission).toHaveBeenCalledWith([
      { accessType: "read", recordType: "Steps" }, { accessType: "read", recordType: "ExerciseSession" },
      { accessType: "read", recordType: "ActiveCaloriesBurned" }, { accessType: "read", recordType: "Weight" }, { accessType: "write", recordType: "Weight" },
    ]);
  });

  it("counts a write-only grant as not connected", async () => {
    const hc = fakeHc({ granted: [{ accessType: "write", recordType: "Weight" }] });
    expect(await provider(hc).requestPermissions()).toBe(false);
    expect(await provider(hc).hasPermissions()).toBe(false);
  });
});

describe("reading", () => {
  const since = new Date("2026-10-01T00:00:00Z");

  it("reads weights in kg, skipping the ones this app wrote itself", async () => {
    const hc = fakeHc();
    hc.readRecords.mockResolvedValue({ records: [
      { time: "2026-10-20T07:00:00Z", weight: { inKilograms: 82.44 }, metadata: { id: "a", dataOrigin: "com.scale.app" } },
      { time: "2026-10-21T07:00:00Z", weight: { inKilograms: 82.0 }, metadata: { id: "b", dataOrigin: "com.bilel.coachdiet" } },
    ] });
    expect(await provider(hc, "com.bilel.coachdiet").readWeights(since)).toEqual([{ externalId: "a", measuredAt: "2026-10-20T07:00:00Z", weightKg: 82.4 }]);
  });

  it("returns nothing for data types the user did not allow", async () => {
    const hc = fakeHc({ granted: [{ accessType: "read", recordType: "Steps" }] });
    const p = provider(hc);
    expect(await p.readWeights(since)).toEqual([]);
    expect(await p.readWorkouts(since)).toEqual([]);
    expect(hc.readRecords).not.toHaveBeenCalled();
  });

  it("turns exercise sessions into workouts with names, minutes and calories, ignoring tiny ones", async () => {
    const hc = fakeHc();
    hc.readRecords.mockResolvedValue({ records: [
      { startTime: "2026-10-20T07:00:00Z", endTime: "2026-10-20T07:35:00Z", exerciseType: 56, metadata: { id: "s1" } },
      { startTime: "2026-10-20T18:00:00Z", endTime: "2026-10-20T19:00:00Z", exerciseType: 80, title: "  Leg day ", metadata: { id: "s2" } },
      { startTime: "2026-10-20T20:00:00Z", endTime: "2026-10-20T20:00:20Z", exerciseType: 56, metadata: { id: "s3" } },
    ] });
    hc.aggregateRecord.mockResolvedValueOnce({ ACTIVE_CALORIES_TOTAL: { inKilocalories: 312.6 } }).mockRejectedValueOnce(new Error("no data"));

    expect(await provider(hc).readWorkouts(since)).toEqual([
      { externalId: "s1", workoutType: "Running", startedAt: "2026-10-20T07:00:00Z", durationMin: 35, caloriesBurned: 313 },
      { externalId: "s2", workoutType: "Leg day", startedAt: "2026-10-20T18:00:00Z", durationMin: 60, caloriesBurned: null },
    ]);
  });

  it("builds daily steps and active calories from period aggregation", async () => {
    const hc = fakeHc();
    hc.aggregateGroupByPeriod
      .mockResolvedValueOnce([
        { startTime: "2026-10-20T00:00:00", endTime: "2026-10-21T00:00:00", result: { COUNT_TOTAL: 8421 } },
        { startTime: "2026-10-21T00:00:00", endTime: "2026-10-22T00:00:00", result: { COUNT_TOTAL: 0 } },
      ])
      .mockResolvedValueOnce([
        { startTime: "2026-10-20T00:00:00", endTime: "2026-10-21T00:00:00", result: { ACTIVE_CALORIES_TOTAL: { inKilocalories: 410.4 } } },
        { startTime: "2026-10-22T00:00:00", endTime: "2026-10-23T00:00:00", result: { ACTIVE_CALORIES_TOTAL: { inKilocalories: 90 } } },
      ]);

    expect(await provider(hc).readDays(since)).toEqual([
      { date: "2026-10-20", steps: 8421, activeKcal: 410 },
      { date: "2026-10-21", steps: 0, activeKcal: null },
      { date: "2026-10-22", steps: 0, activeKcal: 90 },
    ]);
    const request = hc.aggregateGroupByPeriod.mock.calls[0][0];
    expect(request).toMatchObject({ recordType: "Steps", timeRangeSlicer: { period: "DAYS", length: 1 } });
  });
});

describe("writing", () => {
  it("writes a weight in kilograms", async () => {
    const hc = fakeHc();
    await provider(hc).writeWeight(81.5, new Date("2026-10-21T08:00:00Z"));
    expect(hc.insertRecords).toHaveBeenCalledWith([{ recordType: "Weight", time: "2026-10-21T08:00:00.000Z", weight: { value: 81.5, unit: "kilograms" } }]);
  });

  it("refuses to write without the write permission", async () => {
    const hc = fakeHc({ granted: [{ accessType: "read", recordType: "Weight" }] });
    await expect(provider(hc).writeWeight(81.5, new Date())).rejects.toThrow(/not granted/);
    expect(hc.insertRecords).not.toHaveBeenCalled();
  });

  it("opens Health Connect's own settings", () => {
    const hc = fakeHc();
    provider(hc).openSettings();
    expect(hc.openHealthConnectSettings).toHaveBeenCalled();
  });
});
