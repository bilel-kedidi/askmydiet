import { formatWaist, waistFromInput } from "@/lib/units";

describe("waist units", () => {
  it("shows cm or inches", () => {
    expect(formatWaist(91.4, "metric")).toBe("91.4 cm");
    expect(formatWaist(91.4, "imperial")).toBe("36 in");
    expect(formatWaist(null, "metric")).toBe("—");
  });

  it("reads a field back to cm", () => {
    expect(waistFromInput("91,4", "metric")).toBe(91.4);
    expect(waistFromInput("36", "imperial")).toBe(91.4);
    expect(waistFromInput("", "metric")).toBeUndefined();
    expect(waistFromInput("abc", "metric")).toBeNaN();
  });
});
