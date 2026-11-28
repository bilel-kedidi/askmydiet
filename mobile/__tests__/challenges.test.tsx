import { fireEvent, render, screen } from "@testing-library/react-native";

import type { ChallengeBoard } from "@/api/types";
import Challenges from "@/app/(app)/challenges";
import { toISODate } from "@/lib/dates";
import { ChallengeCard } from "@/ui/ChallengeParts";

const mockStart = jest.fn();
const mockPush = jest.fn();
let mockBoard: ChallengeBoard;

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/stores/auth", () => ({ useAuth: () => "metric", selectUnits: () => "metric" }));
jest.mock("@/api/hooks", () => ({
  useChallenges: () => ({ data: mockBoard, isPending: false, error: null, refetch: jest.fn() }),
  useStartChallenge: () => ({ mutate: mockStart, isPending: false }),
  useStopChallenge: () => ({ mutate: jest.fn(), isPending: false }),
}));

const idle: ChallengeBoard = {
  available: true, active: null, completed: [],
  catalog: [{ key: "log_meals", length: 7, goal: 5, needs_health: false }, { key: "steps", length: 14, goal: 10, needs_health: true }],
};
const running: ChallengeBoard = {
  ...idle,
  active: {
    id: "1", key: "log_meals", started_on: "2026-11-25", ends_on: "2026-12-01", length: 7, goal: 5, threshold: null, done_days: 2, today_done: false, days_left: 4, reachable: true,
    days: ["25", "26", "27", "28", "29", "30", "31"].map((d, i) => ({ date: `2026-11-${d}`, done: i < 2 ? true : i < 4 ? false : null })),
  },
};

beforeEach(() => { mockBoard = idle; mockStart.mockClear(); mockPush.mockClear(); });

it("starts a challenge, and asks to connect health data for steps first", async () => {
  await render(<Challenges />);
  await fireEvent.press(screen.getByRole("button", { name: "Start" }));
  expect(mockStart).toHaveBeenCalledWith("log_meals", expect.anything());
  await fireEvent.press(screen.getByRole("button", { name: "Connect health data" }));
  expect(mockPush).toHaveBeenCalledWith("/health");
});

it("shows progress and that a missed day resets nothing", async () => {
  mockBoard = running;
  await render(<Challenges />);
  expect(screen.getByText("2 of 5 days")).toBeTruthy();
  expect(screen.getByText("A missed day doesn't reset anything.")).toBeTruthy();
  expect(screen.getByText("4 days left, including today")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
});

it("stays kind when the goal is out of reach", async () => {
  mockBoard = { ...running, active: { ...running.active!, reachable: false } };
  await render(<Challenges />);
  expect(screen.getByText(/that's fine/)).toBeTruthy();
});

it("celebrates a challenge completed today", async () => {
  mockBoard = { ...idle, completed: [{ key: "water", completed_on: toISODate() }] };
  await render(<Challenges />);
  expect(screen.getByText("Challenge complete!")).toBeTruthy();
});

it("shows nothing on Today and a gentle note on the screen in wellbeing mode", async () => {
  mockBoard = { available: false, active: null, catalog: [], completed: [] };
  const card = await render(<ChallengeCard />);
  expect(card.toJSON()).toBeNull();
  await render(<Challenges />);
  expect(screen.getByText(/Take care of yourself first/)).toBeTruthy();
});
