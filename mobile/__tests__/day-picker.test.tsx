import { fireEvent, render, screen } from "@testing-library/react-native";

import { DayPicker } from "@/ui/DayPicker";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

it("toggles single days, keeping them sorted", async () => {
  const onChange = jest.fn();
  await render(<DayPicker value={[1, 3]} onChange={onChange} />);
  await fireEvent.press(screen.getByRole("button", { name: "Tue" }));
  expect(onChange).toHaveBeenLastCalledWith([1, 2, 3]);
  await fireEvent.press(screen.getByRole("button", { name: "Mon" }));
  expect(onChange).toHaveBeenLastCalledWith([3]);
});

it("applies the Weekdays and Weekends presets (Sunday is 0)", async () => {
  const onChange = jest.fn();
  await render(<DayPicker value={[]} onChange={onChange} />);
  await fireEvent.press(screen.getByRole("button", { name: "Weekdays" }));
  expect(onChange).toHaveBeenLastCalledWith([1, 2, 3, 4, 5]);
  await fireEvent.press(screen.getByRole("button", { name: "Weekends" }));
  expect(onChange).toHaveBeenLastCalledWith([0, 6]);
});

it("marks the matching preset as selected", async () => {
  await render(<DayPicker value={[0, 1, 2, 3, 4, 5, 6]} onChange={jest.fn()} />);
  expect(screen.getByRole("button", { name: "Every day" }).props.accessibilityState.selected).toBe(true);
  expect(screen.getByRole("button", { name: "Weekdays" }).props.accessibilityState.selected).toBe(false);
});
