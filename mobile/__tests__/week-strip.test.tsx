import { fireEvent, render, screen } from "@testing-library/react-native";

import { WeekStrip } from "@/ui/WeekStrip";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/api/hooks", () => ({
  useDays: () => ({ data: { target: 2000, goal_type: "lose", wellbeing_mode: false, low_intake_kcal: 700,
    days: [{ date: "2026-11-02", calories: 1900 }, { date: "2026-11-03", calories: 2600 }, { date: "2026-11-04", calories: 400 }] } }),
}));

// Wednesday 2026-11-04 is "today"; the strip shows Monday 2 to Sunday 8.
const today = "2026-11-04";

it("lets you pick a past day and not a day after today", async () => {
  const onSelect = jest.fn();
  await render(<WeekStrip selected={today} today={today} onSelect={onSelect} />);

  await fireEvent.press(screen.getByLabelText(/Monday, 2 November|Monday, November 2/));
  expect(onSelect).toHaveBeenCalledWith("2026-11-02");

  await fireEvent.press(screen.getByLabelText(/Friday, 6 November|Friday, November 6/));
  expect(onSelect).toHaveBeenCalledTimes(1);
});

it("goes back a week on the same weekday, and forward only up to today", async () => {
  const onSelect = jest.fn();
  await render(<WeekStrip selected={today} today={today} onSelect={onSelect} />);
  await fireEvent.press(screen.getByRole("button", { name: "Previous week" }));
  expect(onSelect).toHaveBeenLastCalledWith("2026-10-28");

  await fireEvent.press(screen.getByRole("button", { name: "Next week" })); // already on the current week: disabled
  expect(onSelect).toHaveBeenCalledTimes(1);
});

it("names how each day went for screen readers", async () => {
  await render(<WeekStrip selected={today} today={today} onSelect={jest.fn()} />);
  expect(screen.getByLabelText(/2 November.*On target|November 2.*On target/)).toBeTruthy();
  expect(screen.getByLabelText(/3 November.*Well over|November 3.*Well over/)).toBeTruthy();
  expect(screen.getByLabelText(/4 November.*Very low|November 4.*Very low/)).toBeTruthy();
  expect(screen.getByLabelText(/5 November.*Nothing logged|November 5.*Nothing logged/)).toBeTruthy();
});
