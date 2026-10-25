import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Paywall from "@/app/(app)/paywall";

const mockSub = { plan: "free", premium: false, expires_at: null, limits: { coach_messages_per_day: 5, estimates_per_day: 3 }, usage: { coach_messages_today: 1, estimates_today: 0 }, features: { ai_checkins: false }, upgrade_available: true, ads_enabled: true, premium_limits: { coach_messages_per_day: 50, estimates_per_day: 30, ai_checkins: true, ads: false } };
let mockCurrent = mockSub as typeof mockSub;
const mockBack = jest.fn();
const mockBuy = jest.fn();
let mockPlans: unknown[] = [];

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockBack }) }));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("@/api/hooks", () => ({ useSubscription: () => ({ data: mockCurrent, isPending: false, error: null, refetch: jest.fn() }) }));
jest.mock("@/api/client", () => ({ api: { get: jest.fn(async () => ({ premium: true })) } }));
jest.mock("@/purchases", () => ({
  purchasesAvailable: () => true,
  loadPlans: async () => mockPlans,
  buy: (...a: unknown[]) => mockBuy(...a),
  restore: jest.fn(),
  PurchaseCancelled: class extends Error {},
}));

describe("Paywall", () => {
  beforeEach(() => {
    mockCurrent = mockSub;
  });

  it("lists the store's plans and buys the chosen one, then waits for the server to confirm", async () => {
    mockPlans = [{ id: "monthly", title: "Premium", price: "$4.99", period: "month", trial: "7 days free", pkg: {} }];
    await render(<Paywall />);
    const button = await screen.findByText("7 days free, then $4.99 / month");
    await fireEvent.press(button);
    await waitFor(() => expect(mockBuy).toHaveBeenCalledWith(expect.objectContaining({ id: "monthly" })));
  });

  it("shows today's free usage and the premium limits", async () => {
    mockPlans = [];
    mockCurrent = { ...mockSub, usage: { coach_messages_today: 2, estimates_today: 3 } };
    await render(<Paywall />);
    expect(screen.getByText("Go further with Premium")).toBeTruthy();
    expect(screen.getByText("Coach messages: 3 of 5 left today")).toBeTruthy();
    expect(screen.getByText("Calorie estimates: Daily limit reached")).toBeTruthy();
    expect(screen.getByText("Premium: Up to 50 a day")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Maybe later" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("thanks premium users instead of selling to them", async () => {
    mockPlans = [];
    mockCurrent = { ...mockSub, plan: "premium", premium: true, upgrade_available: false };
    await render(<Paywall />);
    expect(screen.getByText("You're on Premium")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Manage subscription" })).toBeTruthy();
  });

  it("says purchases are unavailable when the store has no plans", async () => {
    mockPlans = [];
    await render(<Paywall />);
    expect(await screen.findByText(/Purchases aren't available/)).toBeTruthy();
  });
});
