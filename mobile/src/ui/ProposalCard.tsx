import type { PlanChangeProposal, ProposalChange } from "@/api/types";
import { t } from "@/i18n";
import { weekdayShort } from "@/lib/dates";
import { Button, ButtonRow, Card, Text } from "@/ui";

export function describeChange(c: ProposalChange): string {
  const f = c.fields ?? {};
  const bits = [
    f.title,
    f.time_of_day && t("common.proposal.at", { time: f.time_of_day }),
    f.days_of_week && (f.days_of_week.length === 7 ? t("common.proposal.everyDay") : f.days_of_week.map((d) => weekdayShort(d)).join(", ")),
    f.target_calories && `${f.target_calories} kcal`,
    f.target_duration_min && `${f.target_duration_min} min`,
    f.active === false && t("common.proposal.paused"),
  ].filter(Boolean);
  switch (c.action) {
    case "add": return t("common.proposal.add", { what: bits.join(" · ") });
    case "update": return t("common.proposal.change", { what: bits.join(" · ") || t("common.proposal.planItem") });
    case "remove": return t("common.proposal.removeItem");
    case "set_calorie_target": return t("common.proposal.calorieTarget", { calories: c.calories });
  }
}

export function ProposalCard({ proposal, onDecide, busy }: {
  proposal: PlanChangeProposal; onDecide: (decision: "accept" | "reject") => void; busy?: boolean;
}) {
  return (
    <Card>
      <Text variant="caption">{t("common.proposal.suggested")}</Text>
      <Text>{proposal.summary}</Text>
      {proposal.changes.map((c, i) => <Text key={i} variant="caption">• {describeChange(c)}</Text>)}
      {proposal.status === "pending" ? (
        <ButtonRow>
          <Button title={t("common.accept")} onPress={() => onDecide("accept")} loading={busy} />
          <Button title={t("common.notNow")} variant="secondary" onPress={() => onDecide("reject")} disabled={busy} />
        </ButtonRow>
      ) : (
        <Text variant="caption">{proposal.status === "accepted" ? t("common.proposal.applied") : t("common.proposal.dismissed")}</Text>
      )}
    </Card>
  );
}
