import { render, screen } from "@testing-library/react-native";

import type { WeeklyBudget } from "@/api/types";
import { WeeklyBudgetCard } from "@/ui/WeeklyBudgetCard";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const today = "2026-11-25";
const base: WeeklyBudget = {
  status: "on_track", from: "2026-11-23", to: "2026-11-29", daily_target: 2000, weekly_budget: 14000, eaten_kcal: 3500, remaining_kcal: 8500,
  today_over_kcal: 0, week_over_kcal: 0, adjusted_target: null, daily_cut: 0, plan_days: 0, recovered_kcal: 0, leftover_kcal: 0,
  days: [23, 24, 25, 26, 27, 28, 29].map((d) => ({ date: `2026-11-${d}`, target: 2000, eaten: d <= 25 ? 1800 : null })),
  balance_kcal: null, light_snacks: [],
};

it("stays quiet while the week is on track", async () => {
  await render(<WeeklyBudgetCard budget={base} today={today} />);
  expect(screen.getByText(/kcal left of/)).toBeTruthy();
  expect(screen.queryByText(/Don't give up/)).toBeNull();
  expect(screen.queryByText("Talk to your coach")).toBeNull();
});

it("encourages, shows the gentle plan and light snacks after a big day", async () => {
  await render(<WeeklyBudgetCard today={today} budget={{ ...base, status: "today_over", today_over_kcal: 1000, week_over_kcal: 1000, adjusted_target: 1750, daily_cut: 250, plan_days: 4, balance_kcal: 2400, light_snacks: [{ key: "orange", kcal: 60 }] }} />);
  expect(screen.getByText("Big day? Don't give up now")).toBeTruthy();
  expect(screen.getByText(/under what you burn/)).toBeTruthy();
  expect(screen.getByText(/a day for 4 days/)).toBeTruthy();
  expect(screen.getByText("1 orange · 60 kcal")).toBeTruthy();
});

it("says there is nothing to make up on the last day", async () => {
  await render(<WeeklyBudgetCard today={today} budget={{ ...base, status: "today_over", today_over_kcal: 900, week_over_kcal: 900, leftover_kcal: 900 }} />);
  expect(screen.getByText(/new week starts Monday/)).toBeTruthy();
});

it("never offers a catch-up plan in wellbeing mode", async () => {
  await render(<WeeklyBudgetCard today={today} budget={{ ...base, status: "today_over", wellbeing_mode: true, today_over_kcal: 900, week_over_kcal: 900, leftover_kcal: 900 }} />);
  expect(screen.getByText(/No need to make up for it/)).toBeTruthy();
  expect(screen.queryByText(/Gentle plan/)).toBeNull();
});
