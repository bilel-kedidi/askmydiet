import { fireEvent, render, screen } from "@testing-library/react-native";

import type { PlanChangeProposal } from "@/api/types";
import { describeChange, ProposalCard } from "@/ui/ProposalCard";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const proposal: PlanChangeProposal = {
  id: "p1", summary: "Swap Thursday's run for a walk", status: "pending",
  changes: [{ action: "update", plan_item_id: "i1", fields: { title: "Walk", target_duration_min: 20, days_of_week: [4] } }, { action: "set_calorie_target", calories: 1900 }],
};

it("describes changes in plain language", () => {
  expect(describeChange(proposal.changes[0])).toBe("Change: Walk · Thu · 20 min");
  expect(describeChange(proposal.changes[1])).toBe("Daily calorie target → 1900 kcal");
});

it("lets the user accept or dismiss a pending suggestion", async () => {
  const onDecide = jest.fn();
  await render(<ProposalCard proposal={proposal} onDecide={onDecide} />);
  await fireEvent.press(screen.getByRole("button", { name: "Accept" }));
  await fireEvent.press(screen.getByRole("button", { name: "Not now" }));
  expect(onDecide.mock.calls).toEqual([["accept"], ["reject"]]);
});

it("shows the outcome instead of buttons once decided", async () => {
  await render(<ProposalCard proposal={{ ...proposal, status: "accepted" }} onDecide={jest.fn()} />);
  expect(screen.getByText("✓ Applied to your plan")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
});
