import { fireEvent, render, screen } from "@testing-library/react-native";

import { dialMarkers, FastingDial } from "@/ui/FastingDial";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

it("puts a marker where each stage starts, only for stages before the goal", () => {
  expect(dialMarkers(12).map((m) => m.key)).toEqual(["fed", "sugar", "fat"]);
  expect(dialMarkers(16).map((m) => [m.key, m.turn])).toEqual([["fed", 0], ["sugar", 0.25], ["fat", 0.5], ["ketosis", 0.75]]);
  expect(dialMarkers(23)).toHaveLength(5);
});

it("counts down, names the current stage and marks it", async () => {
  await render(<FastingDial elapsed={9 * 3600 + 1800} targetHours={16} />);
  expect(screen.getByText("6:30:00")).toBeTruthy();
  expect(screen.getByText("59% of 16 h")).toBeTruthy();
  expect(screen.getByText("Fat burning")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Fat burning, from 8 h" }).props.accessibilityState).toMatchObject({ selected: true });
});

it("names a tapped stage, and goes back on a second tap", async () => {
  await render(<FastingDial elapsed={3600} targetHours={16} />);
  await fireEvent.press(screen.getByRole("button", { name: "Ketosis, from 12 h" }));
  expect(screen.getByText("Ketosis")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Ketosis, from 12 h" }));
  expect(screen.getByText("Fed state")).toBeTruthy();
});

it("shows the time fasted once the goal is reached", async () => {
  await render(<FastingDial elapsed={13 * 3600} targetHours={12} />);
  expect(screen.getByText("Goal reached")).toBeTruthy();
  expect(screen.getByText("13:00:00")).toBeTruthy();
  expect(screen.getByText("100% of 12 h")).toBeTruthy();
});

it("hides the body stages in wellbeing mode", async () => {
  await render(<FastingDial elapsed={9 * 3600} targetHours={14} stages={false} />);
  expect(screen.queryByText("Fat burning")).toBeNull();
  expect(screen.queryByRole("button", { name: /from 8 h/ })).toBeNull();
  expect(screen.getByText("5:00:00")).toBeTruthy();
});
