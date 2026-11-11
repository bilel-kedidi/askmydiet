import { formatCountdown, secondsLeft } from "@/lib/promo";

describe("promo countdown", () => {
  it("formats days, then hours:minutes:seconds", () => {
    expect(formatCountdown(2 * 86400 + 3 * 3600 + 14 * 60 + 9)).toBe("2d 03:14:09");
    expect(formatCountdown(3725)).toBe("01:02:05");
    expect(formatCountdown(-5)).toBe("00:00:00");
  });

  it("counts against the server clock, never below zero", () => {
    const now = Date.parse("2026-11-27T00:00:00Z");
    expect(secondsLeft("2026-11-27T00:01:00Z", 0, now)).toBe(60);
    // Phone is 30s ahead of the server: the server's offset pulls it back.
    expect(secondsLeft("2026-11-27T00:01:00Z", -30_000, now)).toBe(90);
    expect(secondsLeft("2026-11-26T00:00:00Z", 0, now)).toBe(0);
  });
});
