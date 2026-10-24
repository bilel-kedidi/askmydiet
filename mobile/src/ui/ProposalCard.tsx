import type { PlanChangeProposal, ProposalChange } from "@/api/types";
import { Button, ButtonRow, Card, Text } from "@/ui";

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeChange(c: ProposalChange): string {
  const f = c.fields ?? {};
  const bits = [
    f.title,
    f.time_of_day && `at ${f.time_of_day}`,
    f.days_of_week && (f.days_of_week.length === 7 ? "every day" : f.days_of_week.map((d) => DAY[d]).join(", ")),
    f.target_calories && `${f.target_calories} kcal`,
    f.target_duration_min && `${f.target_duration_min} min`,
    f.active === false && "paused",
  ].filter(Boolean);
  switch (c.action) {
    case "add": return `Add: ${bits.join(" · ")}`;
    case "update": return `Change: ${bits.join(" · ") || "plan item"}`;
    case "remove": return "Remove a plan item";
    case "set_calorie_target": return `Daily calorie target → ${c.calories} kcal`;
  }
}

export function ProposalCard({ proposal, onDecide, busy }: {
  proposal: PlanChangeProposal; onDecide: (decision: "accept" | "reject") => void; busy?: boolean;
}) {
  return (
    <Card>
      <Text variant="caption">Suggested change</Text>
      <Text>{proposal.summary}</Text>
      {proposal.changes.map((c, i) => <Text key={i} variant="caption">• {describeChange(c)}</Text>)}
      {proposal.status === "pending" ? (
        <ButtonRow>
          <Button title="Accept" onPress={() => onDecide("accept")} loading={busy} />
          <Button title="Not now" variant="secondary" onPress={() => onDecide("reject")} disabled={busy} />
        </ButtonRow>
      ) : (
        <Text variant="caption">{proposal.status === "accepted" ? "✓ Applied to your plan" : "Dismissed"}</Text>
      )}
    </Card>
  );
}
