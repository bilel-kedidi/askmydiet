import { dayFill, dayStatus } from "@/lib/dayStatus";

const lose = { target: 2000, goal: "lose" as const, wellbeing: false };

describe("day colours", () => {
  it("rates a day against the target, with a small margin", () => {
    expect(dayStatus({ ...lose, calories: 0 })).toBe("empty");
    expect(dayStatus({ ...lose, calories: 1800 })).toBe("ok");
    expect(dayStatus({ ...lose, calories: 2100 })).toBe("ok");
    expect(dayStatus({ ...lose, calories: 2250 })).toBe("over");
    expect(dayStatus({ ...lose, calories: 2400 })).toBe("high");
  });

  it("never shows eating very little as a success", () => {
    expect(dayStatus({ ...lose, calories: 650 })).toBe("low");
    expect(dayStatus({ ...lose, target: null, calories: 650 })).toBe("low");
  });

  it("is never red in wellbeing mode", () => {
    expect(dayStatus({ ...lose, wellbeing: true, calories: 3500 })).toBe("over");
  });

  it("flags eating too little when the goal is to gain", () => {
    expect(dayStatus({ ...lose, goal: "gain", calories: 1600 })).toBe("under");
    expect(dayStatus({ ...lose, goal: "gain", calories: 2600 })).toBe("ok");
  });

  it("fills by the share of the target eaten, at most full", () => {
    expect(dayFill(1000, 2000)).toBe(0.5);
    expect(dayFill(3000, 2000)).toBe(1);
    expect(dayFill(500, null)).toBe(1);
    expect(dayFill(0, 2000)).toBe(0);
  });
});
