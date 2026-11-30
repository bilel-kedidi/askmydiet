import { render, screen } from "@testing-library/react-native";

import type { WeighIn } from "@/api/types";
import { weightDelta } from "@/lib/units";
import { changeTone, deltas, inRange, pacePerWeek, weightTrend } from "@/lib/weightTrend";
import { WeightHistory, WeightSummary } from "@/ui/WeightParts";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const today = "2026-11-28";
// Newest first, weekly, from 78 kg down to 74.6 kg (the screenshot's data).
const weekly = [74.6, 75.1, 75.8, 76.2, 76.9, 77.4, 78].map((kg, i) => {
  const d = new Date(Date.UTC(2026, 10, 28 - i * 7));
  return { id: String(i), measured_on: d.toISOString().slice(0, 10), weight_kg: kg, note: null } as WeighIn;
});
const lose = { goal_type: "lose" as const, start_weight_kg: 78, target_weight_kg: 70 };

it("summarizes progress, pace and a goal date for a steady, healthy loss", () => {
  const trend = weightTrend(weekly, lose, today)!;
  expect(trend).toMatchObject({ change: -3.4, progressPct: 43, toGo: 4.6, direction: -1 });
  expect(trend.pace).toBeCloseTo(-0.6, 1);
  expect(trend.eta! > "2027-01-01" && trend.eta! < "2027-03-01").toBe(true);
});

it("never projects a goal date from a pace that is too fast or going the wrong way", () => {
  const crash = weekly.map((w, i) => ({ ...w, weight_kg: 74.6 + i * 1.5 })); // 1.5 kg a week
  expect(weightTrend(crash, lose, today)!.eta).toBeNull();
  const up = weekly.map((w, i) => ({ ...w, weight_kg: 74.6 - i * 0.3 }));
  expect(weightTrend(up, lose, today)!.eta).toBeNull();
});

it("needs a few weigh-ins over two weeks before it shows a pace", () => {
  expect(pacePerWeek(weekly.slice(0, 2))).toBeNull();
  expect(pacePerWeek([weekly[0], { ...weekly[1], measured_on: "2026-11-27" }, { ...weekly[2], measured_on: "2026-11-26" }])).toBeNull();
});

it("treats maintain as a band around the start, with no goal or date", () => {
  const trend = weightTrend(weekly.slice(0, 2), { goal_type: "maintain", start_weight_kg: 75, target_weight_kg: 70 }, today)!;
  expect(trend).toMatchObject({ progressPct: null, toGo: null, eta: null, inBand: true });
});

it("works out each change and whether it heads toward the goal", () => {
  expect(deltas(weekly.slice(0, 3))).toEqual([-0.5, -0.7, null]);
  expect(changeTone(-0.5, -1)).toBe("toward");
  expect(changeTone(0.4, -1)).toBe("away");
  expect(changeTone(0.4, 1)).toBe("toward");
  expect(changeTone(0.4, 0)).toBe("neutral");
  expect(inRange(weekly, "1m", today)).toHaveLength(5);
  expect(weightDelta(-0.5, "metric")).toBe("−0.5");
  expect(weightDelta(1, "imperial")).toBe("+2.2");
});

it("shows the summary and the history with changes", async () => {
  await render(<WeightSummary trend={weightTrend(weekly, lose, today)!} target={70} units="metric" today={today} />);
  expect(screen.getByText("−3.4 kg since start")).toBeTruthy();
  expect(screen.getByText("43% there")).toBeTruthy();
  expect(screen.getByText("4.6 kg")).toBeTruthy();
  expect(screen.getByText("at this pace")).toBeTruthy();

  await render(<WeightHistory list={weekly} units="metric" direction={-1} today={today} onDelete={jest.fn()} />);
  expect(screen.getAllByText("−0.5")).toHaveLength(2);
  expect(screen.getByText("−0.4")).toBeTruthy();
  expect(screen.getByText("78 kg")).toBeTruthy();
});
