import { fireEvent, render, screen } from "@testing-library/react-native";

import { StreakCard, WeightProgressCard } from "@/ui/ProgressCards";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const weight = { latest_kg: 60, start_kg: 64, target_kg: 58, goal_type: "lose" as const, progress_pct: 66.7 };

beforeEach(() => mockPush.mockClear());

it("shows the latest weight and the goal, in the user's units, and logs a new weigh-in", async () => {
  await render(<WeightProgressCard weight={weight} units="imperial" />);
  expect(screen.getByText("132.3 lb")).toBeTruthy();
  expect(screen.getByText("Goal 127.9 lb")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: /Log weight/ }));
  expect(mockPush).toHaveBeenCalledWith("/add-weight");
});

it("says 'maintain around' for a maintain goal", async () => {
  await render(<WeightProgressCard weight={{ ...weight, goal_type: "maintain", progress_pct: null }} units="metric" />);
  expect(screen.getByText("Maintain around 64 kg")).toBeTruthy();
});

it("shows the streak and ticks the logged days of the week", async () => {
  const logged = new Set(["2026-11-23", "2026-11-24", "2026-11-26"]);
  await render(<StreakCard streak={2} best={5} date="2026-11-26" today="2026-11-26" loggedDays={logged} />);
  expect(screen.getByText("2")).toBeTruthy();
  expect(screen.getByText("day streak")).toBeTruthy();
  expect(screen.getByText("Best: 5 days")).toBeTruthy();
  expect(screen.getByLabelText(/Mon ✓, Tue ✓, Wed –, Thu ✓, Fri –/)).toBeTruthy();
});
