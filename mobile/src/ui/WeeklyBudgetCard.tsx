import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import type { WeeklyBudget } from "@/api/types";
import { weekdayShort } from "@/lib/dates";
import { Button, Card, ProgressBar, Row, Text, spacing, useTheme } from "@/ui";

/** The week as one calorie budget. After a big day it encourages, shows a gentle temporary plan and light snack ideas, so one meal does not turn into giving up. */
export function WeeklyBudgetCard({ budget: b, today }: { budget: WeeklyBudget; today: string }) {
  const { t: tr } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const num = (n: number) => n.toLocaleString();
  const off = b.status !== "on_track";
  const covered = off && b.week_over_kcal === 0;

  return (
    <Card>
      <Text variant="heading">{tr("weekly.title")}</Text>
      <Text muted>
        {b.remaining_kcal > 0 ? tr("weekly.left", { n: num(b.remaining_kcal), total: num(b.weekly_budget) }) : tr("weekly.usedUp", { total: num(b.weekly_budget) })}
      </Text>
      <ProgressBar value={b.weekly_budget - Math.max(0, b.remaining_kcal)} max={b.weekly_budget} over={b.remaining_kcal < 0} />

      <Row style={{ alignItems: "flex-start", gap: 2 }}>
        {b.days.map((day) => (
          <View key={day.date} style={{ flex: 1, alignItems: "center", borderRadius: 8, paddingVertical: 4, backgroundColor: day.date === today ? theme.tint : "transparent" }}>
            <Text variant="caption">{weekdayShort(new Date(`${day.date}T12:00:00`).getDay())}</Text>
            {/* Eaten for past days and today, the (possibly lighter) target for the days to come. */}
            <Text variant="caption" muted={day.date > today} style={{ fontWeight: day.date <= today ? "700" : "400" }} numberOfLines={1} adjustsFontSizeToFit>
              {day.date > today ? num(day.target) : day.eaten ? num(day.eaten) : "—"}
            </Text>
          </View>
        ))}
      </Row>

      {off ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
          <Text style={{ fontWeight: "700", color: theme.primary }}>{tr(b.status === "today_over" ? "weekly.bigDay" : "weekly.weekOver")}</Text>
          {covered ? <Text>{tr("weekly.covered")}</Text> : null}
          {b.balance_kcal != null && b.balance_kcal !== 0 ? (
            <Text>{b.balance_kcal > 0 ? tr("weekly.stillUnder", { n: num(b.balance_kcal) }) : tr("weekly.above", { n: num(-b.balance_kcal) })}</Text>
          ) : null}
          {b.adjusted_target ? <Text style={{ fontWeight: "700" }}>{tr("weekly.plan", { kcal: num(b.adjusted_target), count: b.plan_days })}</Text> : null}
          {b.adjusted_target && b.leftover_kcal > 0 ? <Text muted>{tr("weekly.leftover", { n: num(b.leftover_kcal) })}</Text> : null}
          {!covered && !b.adjusted_target ? <Text>{tr(b.wellbeing_mode ? "weekly.noCatchUp" : "weekly.newWeek")}</Text> : null}
          <Text muted>{tr("weekly.noSkip")}</Text>
        </View>
      ) : null}

      {b.light_snacks.length > 0 ? (
        <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
          <Text>{tr("weekly.hungry")}</Text>
          {b.light_snacks.map((s) => (
            <Text key={s.key} muted>{tr("weekly.snack", { name: tr(`weekly.snacks.${s.key}`), kcal: s.kcal })}</Text>
          ))}
        </View>
      ) : null}

      {off ? <Button title={tr("weekly.talk")} variant="secondary" onPress={() => router.push("/coach")} /> : null}
    </Card>
  );
}
