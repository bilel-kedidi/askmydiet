import { fireEvent, render, screen } from "@testing-library/react-native";

import { ApiError } from "@/api/client";
import type { Subscription } from "@/api/types";
import { coachMeter, estimateMeter, leftToday, meter } from "@/lib/plan";

const free: Subscription = {
  plan: "free", premium: false, sponsored_by: null, expires_at: null, upgrade_available: true,
  limits: { coach_messages_per_day: 5, estimates_per_day: 3 }, usage: { coach_messages_today: 2, estimates_today: 3 },
  features: { ai_checkins: false }, ads_enabled: true, premium_limits: { coach_messages_per_day: 50, estimates_per_day: 30, ai_checkins: true, ads: false },
};


describe("meters", () => {
  it("counts what is left and flags a reached limit", () => {
    expect(meter(2, 5)).toEqual({ used: 2, limit: 5, left: 3, reached: false });
    expect(meter(7, 5)).toEqual({ used: 7, limit: 5, left: 0, reached: true });
    expect(leftToday(coachMeter(free))).toBe("3 of 5 left today");
    expect(leftToday(estimateMeter(free))).toBe("Daily limit reached");
  });
});

describe("ApiError.upgradeRequired", () => {
  it("is true only for rate limits that an upgrade would lift", () => {
    const hit = (upgrade: boolean) => new ApiError(429, "rate_limited", "x", { reason: "daily_messages", upgrade } as never);
    expect(hit(true).upgradeRequired).toBe(true);
    expect(hit(false).upgradeRequired).toBe(false);
    expect(new ApiError(422, "validation_failed", "x").upgradeRequired).toBe(false);
  });
});
