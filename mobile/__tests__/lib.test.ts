import { addDays, formatDay, toISODate } from "@/lib/dates";
import { parseNumber } from "@/lib/forms";
import { isProfileComplete } from "@/lib/profile";

describe("dates", () => {
  it("formats local dates", () => expect(toISODate(new Date(2026, 0, 5))).toBe("2026-01-05"));
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("labels today and yesterday", () => {
    expect(formatDay("2026-10-24", "2026-10-24")).toBe("Today");
    expect(formatDay("2026-10-23", "2026-10-24")).toBe("Yesterday");
  });
});

describe("parseNumber", () => {
  it("accepts comma decimals", () => expect(parseNumber("82,5")).toBe(82.5));
  it("returns undefined for empty input", () => expect(parseNumber("  ")).toBeUndefined());
  it("returns NaN for garbage", () => expect(parseNumber("abc")).toBeNaN());
});

describe("isProfileComplete", () => {
  const full = {
    birth_date: "1990-01-01", sex: "male", height_cm: 180, activity_level: "light", start_weight_kg: 90,
    target_weight_kg: 80, target_date: null, daily_calorie_target: 2000, daily_water_target_ml: null, water_target_ml: 2800, goal_type: "lose",
  } as const;
  it("is true when all required fields exist", () => expect(isProfileComplete({ ...full })).toBe(true));
  it("is false when the calorie target is missing", () => expect(isProfileComplete({ ...full, daily_calorie_target: null })).toBe(false));
  it("is false while loading", () => expect(isProfileComplete(undefined)).toBe(false));
});

describe("startOfWeek", () => {
  it("returns the Monday of the week, for any day in it", () => {
    const { startOfWeek } = require("@/lib/dates");
    expect(startOfWeek("2026-11-02")).toBe("2026-11-02"); // Monday
    expect(startOfWeek("2026-11-04")).toBe("2026-11-02");
    expect(startOfWeek("2026-11-08")).toBe("2026-11-02"); // Sunday belongs to the week before
    expect(startOfWeek("2026-11-09")).toBe("2026-11-09");
    expect(startOfWeek("2026-01-01")).toBe("2025-12-29"); // across the year end
  });
});
