import { ageOn, formatLongDate, formatWeeks, validateAboutYou } from "@/lib/goal";

describe("ageOn", () => {
  it("counts whole years, handling birthdays not yet reached", () => {
    expect(ageOn("1990-05-01", new Date(2026, 4, 1))).toBe(36);
    expect(ageOn("1990-05-01", new Date(2026, 3, 30))).toBe(35);
  });
});

describe("validateAboutYou", () => {
  const ok = { sex: "male", birthDate: "1990-05-01", height: "178", weight: "85" };
  it("accepts valid input", () => expect(validateAboutYou(ok)).toEqual({}));
  it("requires adults", () => {
    const year = new Date().getFullYear() - 17;
    expect(validateAboutYou({ ...ok, birthDate: `${year}-01-01` }).birthDate).toMatch(/18/);
  });
  it("rejects out-of-range or missing body measures and a missing sex", () => {
    const e = validateAboutYou({ sex: null, birthDate: "1990-05-01", height: "20", weight: "" });
    expect(Object.keys(e).sort()).toEqual(["height", "sex", "weight"]);
  });
  it("accepts comma decimals", () => expect(validateAboutYou({ ...ok, weight: "85,5" })).toEqual({}));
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
