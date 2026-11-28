import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Fast } from "@/api/types";
import { endChoices } from "@/lib/fasting";
import { FastEndChoice } from "@/ui/FastEndChoice";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-native-community/datetimepicker", () => () => null);

const H = 3600e3;
const now = Date.UTC(2026, 10, 28, 20);
const fast = (startedHoursAgo: number, hours = 16): Fast => {
  const start = now - startedHoursAgo * H;
  return { id: "f1", protocol: "16_8", target_hours: hours, started_at: new Date(start).toISOString(), ended_at: null, goal_at: new Date(start + hours * H).toISOString(), elapsed_seconds: 0, completed: false };
};

describe("end choices", () => {
  it("asks nothing for a fast ended on time", () => {
    expect(endChoices(fast(10), null, now).map((c) => c.key)).toEqual(["now"]);
    expect(endChoices(fast(16.5), null, now).map((c) => c.key)).toEqual(["now"]);
  });

  it("offers the goal time once the fast is well past it", () => {
    const c = endChoices(fast(30), null, now);
    expect(c.map((x) => x.key)).toEqual(["goal", "now"]);
    expect(c[0].at.getTime()).toBe(now - 14 * H);
  });

  it("offers the time a meal was logged during the fast, even before the goal", () => {
    const meal = new Date(now - 2 * H).toISOString();
    expect(endChoices(fast(10), meal, now).map((x) => x.key)).toEqual(["meal", "now"]);
    expect(endChoices(fast(30), meal, now).map((x) => x.key)).toEqual(["goal", "meal", "now"]);
    expect(endChoices(fast(10), new Date(now - 11 * H).toISOString(), now).map((x) => x.key)).toEqual(["now"]); // before the start
  });
});

it("ends at the chosen time, or keeps the fast running", async () => {
  const onEnd = jest.fn();
  const onCancel = jest.fn();
  const f = fast(30);
  await render(<FastEndChoice fast={f} choices={endChoices(f, null, now)} onEnd={onEnd} onCancel={onCancel} />);
  expect(screen.getByText("When did you stop fasting?")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: /At my goal time/ }));
  expect(onEnd).toHaveBeenCalledWith(new Date(now - 14 * H));
  await fireEvent.press(screen.getByRole("button", { name: "Keep going" }));
  expect(onCancel).toHaveBeenCalled();
});
