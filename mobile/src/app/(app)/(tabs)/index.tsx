import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { useActivitySuggestion, useSubscription, useAddWater, useCreateWorkout, useDashboard, useDays, useDeleteWater, useDismissActivitySuggestion, usePlan, useUpdateProfile, useWaterOn } from "@/api/hooks";
import { ACTIVITY_OPTIONS } from "@/lib/goal";
import type { PlanEntry } from "@/api/types";
import { addDays, formatDay, formatLongDay, startOfWeek, toISODate } from "@/lib/dates";
import { formatVolume, waterPresets } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, ButtonRow, Card, LinkText, QueryState, Row, Screen, Text, spacing } from "@/ui";
import { CalendarButton, WeekStrip } from "@/ui/WeekStrip";
import { usePendingMeals } from "@/ui/OfflineSync";
import { UpsellCard } from "@/ui/UpsellCard";
import { WeeklyBudgetCard } from "@/ui/WeeklyBudgetCard";
import { ChallengeCard } from "@/ui/ChallengeParts";
import { LowIntakeCard } from "@/ui/LowIntakeCard";
import { StreakCard, WeightProgressCard } from "@/ui/ProgressCards";
import { CalorieHero, DayTiles, QuickActions, StreakChip } from "@/ui/TodayParts";
import { pickAlert } from "@/lib/todayAlert";

export default function Today() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const units = useAuth(selectUnits);
  const name = user?.name;
  const today = toISODate();
  const [date, setDate] = useState(today);
  const isToday = date === today;
  const dash = useDashboard(date);
  const plan = usePlan(date);
  const monday = startOfWeek(date);
  const week = useDays(monday, addDays(monday, 6));
  const subscription = useSubscription().data;
  const pendingMeals = usePendingMeals();
  const logWorkout = useCreateWorkout();
  const waterToday = useWaterOn(date);
  const addWater = useAddWater();
  const deleteWater = useDeleteWater();
  const suggestion = useActivitySuggestion(!!dash.data?.activity).data?.suggestion;
  const updateProfile = useUpdateProfile();
  const dismissSuggestion = useDismissActivitySuggestion();
  const levelName = (l: string) => ACTIVITY_OPTIONS.find((o) => o.value === l)?.title ?? l;
  const lastWater = waterToday.data?.data[0]; // newest first
  const loggedDays = new Set(week.data?.days.filter((x) => x.calories > 0).map((x) => x.date));
  const dayParams = isToday ? undefined : { date };
  const water = waterPresets(units)[0];

  const d = dash.data;
  const alert = d ? pickAlert(d, isToday, !!suggestion) : null;

  const act = (item: PlanEntry) => {
    if (item.kind === "meal") {
      router.push({
        pathname: "/add-meal",
        params: { ...dayParams, plan_item_id: item.id, name: item.title, calories: String(item.target_calories ?? ""), meal_type: item.category ?? "" },
      });
    }
  };

  return (
    <Screen>
      <Row style={{ gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text variant="title" numberOfLines={1}>{name ? tr("screens.today.hi", { name }) : tr("common.today")}</Text>
          <Row style={{ justifyContent: "flex-start", gap: spacing.md }}>
            <Text muted>{formatLongDay(date)}</Text>
            {isToday ? null : (
              <Pressable accessibilityRole="button" onPress={() => setDate(today)} hitSlop={8}>
                <LinkText>{tr("common.today")}</LinkText>
              </Pressable>
            )}
          </Row>
        </View>
        {d ? <StreakChip days={d.streak_days} /> : null}
        <CalendarButton value={date} today={today} onChange={setDate} />
      </Row>
      <WeekStrip selected={date} today={today} onSelect={setDate} />
      {pendingMeals > 0 ? <Card><Text muted>{tr("screens.offline.pending", { count: pendingMeals })}</Text></Card> : null}
      <QueryState loading={dash.isPending} error={dash.error} onRetry={dash.refetch} />

      {d ? (
        <>
          <CalorieHero d={d} isToday={isToday} onOpen={() => router.push({ pathname: "/nutrition", params: dayParams })} />
          <QuickActions d={d} subscription={subscription} date={date} isToday={isToday} waterLabel={water.label}
            onWater={() => addWater.mutate({ amount_ml: water.ml, logged_on: date })} waterBusy={addWater.isPending} />

          {alert === "lowIntake" ? <LowIntakeCard oneMeal={!!d.low_intake_one_meal} /> : null}
          {alert === "budget" && d.weekly_budget ? <WeeklyBudgetCard budget={d.weekly_budget} today={today} /> : null}
          {alert === "activity" && suggestion ? (
            <Card>
              <Text variant="heading">{tr("screens.today.activityTitle")}</Text>
              <Text muted>
                {tr("screens.today.activityBody", { days: suggestion.days_with_data, steps: suggestion.avg_steps.toLocaleString(), suggested: levelName(suggestion.suggested_level), current: levelName(suggestion.current_level), from: suggestion.current_calorie_target, to: suggestion.suggested_calorie_target })}
              </Text>
              <ButtonRow>
                <Button title={tr("screens.today.update")} onPress={() => updateProfile.mutate({ activity_level: suggestion.suggested_level, daily_calorie_target: suggestion.suggested_calorie_target }, { onSuccess: () => dismissSuggestion.mutate(undefined) })} loading={updateProfile.isPending} />
                <Button title={tr("common.notNow")} variant="secondary" onPress={() => dismissSuggestion.mutate(undefined)} />
              </ButtonRow>
            </Card>
          ) : null}
          {alert === "milestone" ? (
            <Card><Text variant="heading">{tr("screens.today.streakBadge", { days: tr("screens.today.streakDays", { count: d.streak_days }) })}</Text></Card>
          ) : null}
          {alert === "upsell" ? <UpsellCard dashboard={d} subscription={subscription} /> : null}

          <DayTiles d={d} units={units} date={date} isToday={isToday}
            onUndoWater={lastWater ? () => deleteWater.mutate(lastWater.id) : undefined}
            undoLabel={lastWater ? tr("screens.today.undoLast", { amount: formatVolume(lastWater.amount_ml, units) }) : undefined} />

          <Text variant="heading">{tr("screens.today.progressTitle")}</Text>
          <Row style={{ alignItems: "stretch" }}>
            <WeightProgressCard weight={d.weight} units={units} />
            <StreakCard streak={d.streak_days} best={d.best_streak_days} date={date} today={today} loggedDays={loggedDays} />
          </Row>

          {isToday ? <ChallengeCard /> : null}
        </>
      ) : null}

      <Text variant="heading">{isToday ? tr("screens.today.todaysPlan") : tr("screens.today.planFor", { day: formatDay(date, today) })}</Text>
      <QueryState loading={plan.isPending} error={plan.error} onRetry={plan.refetch} />
      {plan.data?.data.length === 0 ? (
        <Card><Text muted>{tr("screens.today.nothingPlanned")}</Text><Button title={tr("screens.today.setUpPlan")} variant="secondary" onPress={() => router.push("/plan")} /></Card>
      ) : null}
      {plan.data?.data.map((item) => (
        <Card key={item.id}>
          <Row>
            <Text style={{ flex: 1 }}>{item.time_of_day ? `${item.time_of_day}  ` : ""}{item.title}</Text>
            {item.status !== "pending" ? <Text variant="caption">{item.status === "done" ? tr("screens.today.done") : tr("screens.today.skipped")}</Text> : null}
          </Row>
          {item.status === "pending" ? (
            item.kind === "meal" ? (
              <Button title={tr("screens.today.logIt")} variant="secondary" onPress={() => act(item)} />
            ) : (
              <ButtonRow>
                <Button title={tr("screens.today.doneBtn")} onPress={() => logWorkout.mutate({ plan_item_id: item.id, performed_on: date, workout_type: item.title, duration_min: item.target_duration_min, status: "done" })} />
                <Button title={tr("screens.today.skip")} variant="secondary" onPress={() => logWorkout.mutate({ plan_item_id: item.id, performed_on: date, workout_type: item.title, status: "skipped" })} />
              </ButtonRow>
            )
          ) : null}
        </Card>
      ))}

    </Screen>
  );
}
