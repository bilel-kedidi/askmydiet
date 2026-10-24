import { fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";

import { ApiError } from "@/api/client";
import type { Subscription } from "@/api/types";
import Paywall from "@/app/(app)/paywall";
import { coachMeter, estimateMeter, leftToday, meter } from "@/lib/plan";

const free: Subscription = {
  plan: "free", premium: false, expires_at: null, upgrade_available: true,
  limits: { coach_messages_per_day: 5, estimates_per_day: 3 }, usage: { coach_messages_today: 2, estimates_today: 3 },
  features: { ai_checkins: false }, ads_enabled: true, premium_limits: { coach_messages_per_day: 50, estimates_per_day: 30, ai_checkins: true, ads: false },
};

let mockCurrent: { data?: Subscription };
const mockBack = jest.fn();
jest.mock("@/api/hooks", () => ({ useSubscription: () => ({ ...mockCurrent, isPending: false, error: null, refetch: jest.fn() }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockBack }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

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

describe("Paywall stub", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows today's free usage, the premium limits, and an honest not-available-yet purchase", async () => {
    mockCurrent = { data: free };
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await render(<Paywall />);

    expect(screen.getByText("Go further with Premium")).toBeTruthy();
    expect(screen.getByText("Coach messages: 3 of 5 left today")).toBeTruthy();
    expect(screen.getByText("Calorie estimates: Daily limit reached")).toBeTruthy();
    expect(screen.getByText("Premium: Up to 50 a day")).toBeTruthy();
    expect(screen.getByText(/Pricing will appear here/)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Start free trial" }));
    expect(alert).toHaveBeenCalledWith("Not available yet", expect.stringContaining("Purchases aren't connected"));

    await fireEvent.press(screen.getByRole("button", { name: "Maybe later" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("thanks premium users instead of selling to them", async () => {
    mockCurrent = { data: { ...free, plan: "premium", premium: true, upgrade_available: false } };
    await render(<Paywall />);
    expect(screen.getByText("You're on Premium")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start free trial" })).toBeNull();
  });
});
