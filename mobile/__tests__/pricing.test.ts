import { perMonth, periodMonths, savingsPercent } from "@/purchases/pricing";

describe("plan pricing", () => {
  it("turns any period into a monthly price", () => {
    expect(perMonth({ price: 120, period: "P1Y" })).toBe(10);
    expect(perMonth({ price: 4, period: "P1W" })).toBeCloseTo(17.33, 2);
    expect(periodMonths("P2D")).toBeNull();
    expect(perMonth({ price: 5, period: null })).toBeNull();
  });

  it("works out the saving against the monthly plan", () => {
    const all = [{ price: 89.99, period: "P1Y" }, { price: 10.99, period: "P1M" }, { price: 2.79, period: "P1W" }];
    expect(savingsPercent(all[0], all)).toBe(32);
    expect(savingsPercent(all[1], all)).toBeNull();
    expect(savingsPercent(all[2], all)).toBeNull();
    expect(savingsPercent(all[0], [all[0]])).toBeNull();
  });
});
