import { fireEvent, render, screen } from "@testing-library/react-native";

import type { StepSummary } from "@/api/types";
import Steps from "@/app/(app)/steps";

const mockPush = jest.fn();
const mockMutate = jest.fn();
let mockData: StepSummary;

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/api/hooks", () => ({
  useSteps: () => ({ data: mockData, isPending: false, error: null, refetch: jest.fn() }),
  useUpdateProfile: () => ({ mutate: mockMutate, isPending: false }),
}));

const week: StepSummary = {
  connected: true, target: 8000, today: 5000, average: 7500, days_reached: 2,
  days: [22, 23, 24, 25, 26, 27, 28].map((d) => ({ date: `2026-11-${d}`, steps: d === 28 ? 5000 : 7500 })),
};

beforeEach(() => { mockData = week; mockMutate.mockClear(); mockPush.mockClear(); });

it("shows today against the goal with the week's figures", async () => {
  await render(<Steps />);
  expect(screen.getByText(/3,000 steps to go/)).toBeTruthy();
  expect(screen.getByText("2 / 7")).toBeTruthy();
  expect(screen.getByText("7,500")).toBeTruthy();
});

it("saves a new goal and refuses one outside the limits", async () => {
  await render(<Steps />);
  await fireEvent.changeText(screen.getByDisplayValue("8000"), "200");
  await fireEvent.press(screen.getByRole("button", { name: "Save goal" }));
  expect(screen.getByText(/whole number from 1,000 to 50,000/)).toBeTruthy();
  expect(mockMutate).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByDisplayValue("200"), "6000");
  await fireEvent.press(screen.getByRole("button", { name: "Save goal" }));
  expect(mockMutate).toHaveBeenCalledWith({ daily_step_target: 6000 }, expect.anything());
});

it("shows no goal when the server sends none", async () => {
  mockData = { ...week, target: null, days_reached: null };
  await render(<Steps />);
  expect(screen.queryByText("Daily step goal")).toBeNull();
  expect(screen.queryByText(/steps to go/)).toBeNull();
});

it("sends people who have not connected to the health screen", async () => {
  mockData = { ...week, connected: false };
  await render(<Steps />);
  await fireEvent.press(screen.getByRole("button", { name: "Connect health data" }));
  expect(mockPush).toHaveBeenCalledWith("/health");
});
