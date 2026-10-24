import { cmToFtIn, formatHeight, formatVolume, formatWeight, ftInToCm, waterPresets, weightFromInput, weightInput } from "@/lib/units";

describe("weight", () => {
  it("formats kg and lb", () => {
    expect(formatWeight(85, "metric")).toBe("85 kg");
    expect(formatWeight(85, "imperial")).toBe("187.4 lb");
    expect(formatWeight(null, "metric")).toBe("—");
  });
  it("parses input in the user's unit to kg at 0.1 precision, accepting commas", () => {
    expect(weightFromInput("187.4", "imperial")).toBe(85);
    expect(weightFromInput("185,5", "imperial")).toBe(84.1);
    expect(weightFromInput("82,5", "metric")).toBe(82.5);
    expect(weightFromInput("", "metric")).toBeUndefined();
    expect(weightFromInput("abc", "imperial")).toBeNaN();
  });
  it("round-trips through the input field", () => {
    expect(weightFromInput(weightInput(84.8, "imperial"), "imperial")).toBe(84.8);
    expect(weightInput(null, "metric")).toBe("");
  });
});

describe("height", () => {
  it("converts between cm and ft/in", () => {
    expect(cmToFtIn(178)).toEqual({ ft: 5, inches: 10 });
    expect(cmToFtIn(188)).toEqual({ ft: 6, inches: 2 });
    expect(ftInToCm(6, 2)).toBe(188);
    expect(formatHeight(188, "imperial")).toBe("6 ft 2 in");
    expect(formatHeight(188, "metric")).toBe("188 cm");
  });
});

describe("water", () => {
  it("formats volumes", () => {
    expect(formatVolume(250, "metric")).toBe("250 ml");
    expect(formatVolume(2750, "metric")).toBe("2.75 L");
    expect(formatVolume(3000, "imperial")).toBe("101 fl oz");
  });
  it("offers presets in the right unit, always logging ml", () => {
    expect(waterPresets("metric").map((p) => p.ml)).toEqual([250, 500]);
    expect(waterPresets("imperial")).toEqual([{ label: "+ 8 fl oz", ml: 237 }, { label: "+ 16 fl oz", ml: 473 }]);
  });
});
