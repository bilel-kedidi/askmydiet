import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Dashboard, Subscription } from "@/api/types";
import { QuickActions } from "@/ui/TodayParts";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/api/hooks", () => ({ useMealsOn: () => ({ data: { data: [] } }), useCurrentFast: () => ({ data: null }) }));

const sub = (used: number) => ({ limits: { estimates_per_day: 1 }, usage: { estimates_today: used } }) as unknown as Subscription;
const dash = (wellbeing: boolean) => ({ wellbeing_mode: wellbeing }) as Dashboard;
const show = (d: Dashboard, s: Subscription) => render(<QuickActions d={d} subscription={s} date="2026-11-29" isToday waterLabel="+ 250 ml" onWater={jest.fn()} waterBusy={false} />);

beforeEach(() => mockPush.mockClear());

it("always shows four actions, with Snap meal first while a photo estimate is left", async () => {
  await show(dash(false), sub(0));
  expect(screen.getAllByRole("button")).toHaveLength(4);
  await fireEvent.press(screen.getByRole("button", { name: "Snap meal" }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/add-meal", params: { photo: "1" } });
});

it("scans a barcode instead when today's estimates are used up", async () => {
  await show(dash(false), sub(1));
  expect(screen.getAllByRole("button")).toHaveLength(4);
  expect(screen.queryByRole("button", { name: "Snap meal" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Scan barcode" }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/add-meal", params: { scan: "1" } });
});

it("keeps Snap meal in wellbeing mode: logging meals is never blocked", async () => {
  await show(dash(true), sub(0));
  expect(screen.getByRole("button", { name: "Snap meal" })).toBeTruthy();
});

import { DayTiles } from "@/ui/TodayParts";

it("shows short tile labels and the step goal", async () => {
  const d = { water: { consumed_ml: 1250, target_ml: 2600 }, activity: { steps: 6420, active_kcal: null, step_target: 8000 }, workouts_done: 0 } as unknown as Dashboard;
  await render(<DayTiles d={d} units="metric" date="2026-11-29" isToday />);
  expect(screen.getByText("Workouts")).toBeTruthy();
  expect(screen.queryByText("Workouts today")).toBeNull();
  expect(screen.getByText("of 8,000")).toBeTruthy();
  expect(screen.getByText("Today")).toBeTruthy();
});

it("compares workouts with the ones planned for the day", async () => {
  const d = { water: { consumed_ml: 0, target_ml: 2600 }, activity: null, workouts_done: 1, workouts_planned: 2 } as unknown as Dashboard;
  await render(<DayTiles d={d} units="metric" date="2026-11-29" isToday />);
  expect(screen.getByText("of 2")).toBeTruthy();
});
