import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Paywall from "@/app/(app)/paywall";

const mockSub = { plan: "free", premium: false, expires_at: null, limits: { coach_messages_per_day: 5, estimates_per_day: 3 }, usage: { coach_messages_today: 1, estimates_today: 0 }, features: { ai_checkins: false }, upgrade_available: true, ads_enabled: true, premium_limits: { coach_messages_per_day: 50, estimates_per_day: 30, ai_checkins: true, ads: false } };
let mockCurrent = mockSub as typeof mockSub;
const mockBack = jest.fn();
const mockBuy = jest.fn();
let mockPlans: unknown[] = [];

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockBack, replace: jest.fn() }), useLocalSearchParams: () => ({}), Stack: { Screen: () => null } }));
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

  const product = (price: number, period: string, priceString: string) => ({ price, subscriptionPeriod: period, priceString, currencyCode: "USD" });

  it("pitches Premium to free users and buys the chosen plan, then waits for the server to confirm", async () => {
    mockPlans = [{ id: "monthly", title: "Premium", price: "$4.99", period: "month", trial: "7 days free", pkg: { product: product(4.99, "P1M", "$4.99") } }];
    await render(<Paywall />);
    expect(await screen.findByText("Go further, faster")).toBeTruthy();
    expect(await screen.findByText("$4.99 / month")).toBeTruthy();
    expect(screen.getByText("7 days free")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(mockBuy).toHaveBeenCalledWith(expect.objectContaining({ id: "monthly" })));
  });

  it("shows the yearly plan's monthly price and how much it saves", async () => {
    mockPlans = [
      { id: "annual", title: "Premium", price: "$60.00", period: "year", trial: null, pkg: { product: product(60, "P1Y", "$60.00") } },
      { id: "monthly", title: "Premium", price: "$10.00", period: "month", trial: null, pkg: { product: product(10, "P1M", "$10.00") } },
    ];
    await render(<Paywall />);
    expect(await screen.findByText("$5.00 / month")).toBeTruthy();
    expect(screen.getByText("Save 50%")).toBeTruthy();
    expect(screen.getByText("Best value")).toBeTruthy();
  });

  it("lets a free user leave without buying", async () => {
    mockPlans = [];
    await render(<Paywall />);
    await fireEvent.press(await screen.findByText("Not now"));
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
