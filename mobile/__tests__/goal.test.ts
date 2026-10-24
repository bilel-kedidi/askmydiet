import { GOAL_OPTIONS, ageOn, describeGoal, formatLongDate, formatWeeks, goalVerb, validateAboutYou } from "@/lib/goal";

describe("ageOn", () => {
  it("counts whole years, handling birthdays not yet reached", () => {
    expect(ageOn("1990-05-01", new Date(2026, 4, 1))).toBe(36);
    expect(ageOn("1990-05-01", new Date(2026, 3, 30))).toBe(35);
  });
});

describe("validateAboutYou", () => {
  const ok = { sex: "male", birthDate: "1990-05-01", heightCm: 178, weightKg: 85 };
  it("accepts valid input", () => expect(validateAboutYou(ok)).toEqual({}));
  it("requires adults", () => {
    const year = new Date().getFullYear() - 17;
    expect(validateAboutYou({ ...ok, birthDate: `${year}-01-01` }).birthDate).toMatch(/18/);
  });
  it("rejects out-of-range or missing body measures and a missing sex", () => {
    const e = validateAboutYou({ sex: null, birthDate: "1990-05-01", heightCm: 20, weightKg: undefined });
    expect(Object.keys(e).sort()).toEqual(["height", "sex", "weight"]);
  });
});

describe("formatting", () => {
  it("formats durations", () => {
    expect(formatWeeks(6)).toBe("6 weeks");
    expect(formatWeeks(22)).toBe("about 5 months");
    expect(formatWeeks(null)).toBe("");
  });
  it("formats dates and handles missing ones", () => {
    expect(formatLongDate(null)).toBe("—");
    expect(formatLongDate("2027-03-13")).toMatch(/2027/);
  });
});

describe("goal types", () => {
  it("offers lose, maintain and gain", () => expect(GOAL_OPTIONS.map((o) => o.value)).toEqual(["lose", "maintain", "gain"]));
  it("words each goal", () => {
    expect(goalVerb("gain")).toBe("Gain");
    expect(goalVerb("maintain")).toBe("Maintain");
    expect(goalVerb(undefined)).toBe("Lose");
    expect(describeGoal("lose", "90 kg", "80 kg")).toBe("Lose 90 kg → 80 kg");
    expect(describeGoal("gain", "65 kg", "70 kg")).toBe("Gain 65 kg → 70 kg");
    expect(describeGoal("maintain", "80 kg", "80 kg")).toBe("Maintain 80 kg");
  });
});
