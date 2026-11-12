import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { useActivitySuggestion, useSubscription, useAddWater, useCreateWorkout, useDashboard, useDeleteWater, useDismissActivitySuggestion, usePlan, useUpdateProfile, useWaterOn, useWeeklySummary } from "@/api/hooks";
import { ACTIVITY_OPTIONS } from "@/lib/goal";
import type { PlanEntry } from "@/api/types";
import { formatDay, formatLongDay, startOfWeek, toISODate } from "@/lib/dates";
import { formatVolume, formatWeight, waterPresets } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { api } from "@/api/client";
import { Button, ButtonRow, Card, LinkText, ProgressBar, QueryState, Row, Screen, Text, spacing, useTheme } from "@/ui";
import { Ring } from "@/ui/Ring";
import { CalendarButton, WeekStrip } from "@/ui/WeekStrip";
import { usePendingMeals } from "@/ui/OfflineSync";
import { FastingStrip } from "@/ui/FastingCard";
import { UpsellCard } from "@/ui/UpsellCard";

export default function Today() {
  const { t: tr } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const refreshUser = useAuth((s) => s.refreshUser);
  const units = useAuth(selectUnits);
  const name = user?.name;
  const [resent, setResent] = useState(false);
  const today = toISODate();
  const [date, setDate] = useState(today);
  const isToday = date === today;
  const dash = useDashboard(date);
  const plan = usePlan(date);
  const week = useWeeklySummary(date);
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
  const loggedDays = new Set(week.data?.days.filter((d) => d.calories > 0).map((d) => d.date));
  const dayParams = isToday ? undefined : { date };

  useEffect(() => {
    if (user && !user.email_confirmed) void refreshUser();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const d = dash.data;
  const target = d?.calories.target ?? 0;
  const consumed = d?.calories.consumed ?? 0;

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
      <Row>
        <Text variant="title" style={{ flex: 1 }}>{name ? tr("screens.today.hi", { name }) : tr("common.today")}</Text>
        <CalendarButton value={date} max={today} onChange={setDate} />
      </Row>
      <WeekStrip selected={date} today={today} onSelect={setDate} loggedDays={loggedDays} />
      <Row style={{ justifyContent: "flex-start", gap: spacing.md }}>
        <Text muted>{formatLongDay(date)}</Text>
        {isToday ? null : (
          <Pressable accessibilityRole="button" onPress={() => setDate(today)} hitSlop={8}>
            <LinkText>{tr("common.today")}</LinkText>
          </Pressable>
        )}
      </Row>
      {user && !user.email_confirmed ? (
        <Card>
          <Text variant="heading">{tr("screens.today.confirmTitle")}</Text>
          <Text muted>{tr("screens.today.confirmBody", { email: user.email })}</Text>
          {resent ? (
            <Text variant="caption">{tr("screens.today.sent")}</Text>
          ) : (
            <ButtonRow>
              <Button title={tr("screens.today.resend")} variant="secondary" onPress={() => api.post("/auth/email_confirmation").then(() => setResent(true)).catch(() => {})} />
              <Button title={tr("screens.today.iConfirmed")} variant="secondary" onPress={() => void refreshUser()} />
            </ButtonRow>
          )}
        </Card>
      ) : null}
      {pendingMeals > 0 ? <Card><Text muted>{tr("screens.offline.pending", { count: pendingMeals })}</Text></Card> : null}
      <QueryState loading={dash.isPending} error={dash.error} onRetry={dash.refetch} />

      {d ? (
        <>
          <Pressable accessibilityRole="button" accessibilityHint={tr("nutrition.hint")} onPress={() => router.push({ pathname: "/nutrition", params: dayParams })}>
            <Card>
              <Row>
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text variant="heading">{tr("screens.today.calories")}</Text>
                  <Text style={{ fontSize: 34, fontWeight: "700" }}>{consumed.toLocaleString()}<Text muted style={{ fontSize: 16 }}> / {target ? target.toLocaleString() : "—"} {tr("screens.kcal")}</Text></Text>
                  {target > 0 ? <Text muted>{consumed > target ? tr(isToday ? "screens.today.over" : "screens.today.overDay", { n: consumed - target }) : tr(isToday ? "screens.today.onTrack" : "screens.today.onTrackDay")}</Text> : null}
                </View>
                <Ring size={120} stroke={14} progress={target > 0 ? consumed / target : 0} over={target > 0 && consumed > target}>
                  <Text variant="heading">{target > 0 ? `${Math.round((consumed / target) * 100)}%` : "—"}</Text>
                  <Text variant="caption">{tr("screens.today.consumed")}</Text>
                </Ring>
              </Row>
              {isToday ? <FastingStrip /> : null}
            </Card>
          </Pressable>

          <ButtonRow>
            <Button title={tr("screens.today.logMeal")} onPress={() => (dayParams ? router.push({ pathname: "/add-meal", params: dayParams }) : router.push("/meals"))} />
            <Button title={tr("screens.today.logWorkout")} variant="secondary" onPress={() => router.push({ pathname: "/add-workout", params: { ...dayParams, next: "workouts" } })} />
          </ButtonRow>

          <Row style={{ alignItems: "stretch" }}>
            {([
              ["carbs", d.macros.carbs_g, d.macros.targets?.carbs_g, theme.carbs],
              ["protein", d.macros.protein_g, d.macros.targets?.protein_g, theme.protein],
              ["fat", d.macros.fat_g, d.macros.targets?.fat_g, theme.fat],
            ] as const).map(([key, grams, goal, color]) => (
              <Card key={key} style={{ flex: 1, alignItems: "center", paddingHorizontal: spacing.sm }}>
                <Text variant="heading">{tr(`screens.today.${key}`)}</Text>
                <Ring size={72} stroke={9} progress={goal ? grams / goal : 0} colors={[color, color]} over={!!goal && grams > goal}>
                  <Text style={{ fontWeight: "700" }}>{goal ? `${Math.round((grams / goal) * 100)}%` : `${Math.round(grams)}`}</Text>
                </Ring>
                <Text variant="caption">{goal ? tr("screens.today.left", { n: Math.max(0, Math.round(goal - grams)) }) : "g"}</Text>
              </Card>
            ))}
          </Row>

          <Card>
            <Row>
              <Text variant="heading">{tr("screens.today.water")}</Text>
              <Text muted>{d.water.target_ml ? tr("screens.today.toGo", { amount: formatVolume(Math.max(0, d.water.target_ml - d.water.consumed_ml), units) }) : ""}</Text>
            </Row>
            <Text style={{ fontSize: 28, fontWeight: "700" }}>{formatVolume(d.water.consumed_ml, units)}<Text muted> / {d.water.target_ml ? formatVolume(d.water.target_ml, units) : "—"}</Text></Text>
            <ProgressBar value={d.water.consumed_ml} max={d.water.target_ml ?? 0} />
            <ButtonRow>
              {waterPresets(units).map((pr) => <Button key={pr.label} title={pr.label} variant="secondary" onPress={() => addWater.mutate({ amount_ml: pr.ml, logged_on: date })} disabled={addWater.isPending} />)}
            </ButtonRow>
            {lastWater ? (
              <Pressable onPress={() => deleteWater.mutate(lastWater.id)} accessibilityRole="button">
                <LinkText>{tr("screens.today.undoLast", { amount: formatVolume(lastWater.amount_ml, units) })}</LinkText>
              </Pressable>
            ) : null}
          </Card>

          {d.activity ? (
            <Card>
              <Row>
                <Text variant="heading">{tr("screens.today.steps")}</Text>
                <Text muted>{d.activity.active_kcal != null ? tr("screens.today.activeKcal", { n: d.activity.active_kcal }) : ""}</Text>
              </Row>
              <Text style={{ fontSize: 28, fontWeight: "700" }}>{d.activity.steps.toLocaleString()}</Text>
            </Card>
          ) : null}

          {suggestion ? (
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

          <Row style={{ alignItems: "stretch" }}>
            <Card style={{ flex: 1, justifyContent: "space-between" }}><Text variant="caption">{tr("screens.today.streak")}</Text><Text variant="heading">{tr("screens.today.streakDays", { count: d.streak_days })}</Text>{d.best_streak_days > d.streak_days ? <Text variant="caption">{tr("screens.today.bestStreak", { days: tr("screens.today.streakDays", { count: d.best_streak_days }) })}</Text> : null}</Card>
            <Pressable accessibilityRole="button" style={{ flex: 1 }} onPress={() => router.push("/workouts")}><Card style={{ flex: 1, justifyContent: "space-between" }}><Text variant="caption">{isToday ? tr("screens.today.workoutsLabel") : tr("screens.today.workoutsDay")}</Text><Text variant="heading">{tr("screens.today.workoutsToday", { n: d.workouts_done })}</Text></Card></Pressable>
            <Pressable accessibilityRole="button" style={{ flex: 1 }} onPress={() => router.push("/weight")}><Card style={{ flex: 1, justifyContent: "space-between" }}><Text variant="caption">{tr("screens.today.weight")}</Text><Text variant="heading">{formatWeight(d.weight.latest_kg, units)}</Text></Card></Pressable>
          </Row>

          {d.streak_milestone ? (
            <Card><Text variant="heading">{tr("screens.today.streakBadge", { days: tr("screens.today.streakDays", { count: d.streak_milestone }) })}</Text></Card>
          ) : null}
          {isToday ? <UpsellCard dashboard={d} subscription={subscription} /> : null}

          {d.weight.goal_type === "maintain" ? (
            <Card>
              <Text variant="caption">{tr("screens.today.goal")}</Text>
              <Text variant="heading">{tr("screens.today.maintainAround", { weight: formatWeight(d.weight.start_kg, units) })}</Text>
            </Card>
          ) : d.weight.progress_pct != null ? (
            <Card>
              <Text variant="caption">{tr("screens.today.progress", { from: formatWeight(d.weight.start_kg, units), to: formatWeight(d.weight.target_kg, units) })}</Text>
              <ProgressBar value={d.weight.progress_pct} max={100} />
            </Card>
          ) : null}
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

      {week.data ? (
        <Card>
          <Text variant="heading">{startOfWeek(date) === startOfWeek(today) ? tr("screens.today.thisWeek") : tr("screens.today.thatWeek")}</Text>
          <Text muted>
            {[
              tr("screens.today.daysLogged", { count: week.data.days_logged }),
              tr("screens.today.avg", { n: week.data.avg_calories ?? "—" }),
              tr("screens.today.workoutsCount", { count: week.data.workouts_done }),
              week.data.weight_change_kg != null ? `${week.data.weight_change_kg > 0 ? "+" : ""}${formatWeight(week.data.weight_change_kg, units)}` : null,
            ].filter(Boolean).join(" · ")}
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}
