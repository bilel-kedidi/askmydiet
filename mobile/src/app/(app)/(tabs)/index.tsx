import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable } from "react-native";

import { useAddWater, useCreateWorkout, useDashboard, useDeleteWater, usePlan, useWaterToday, useWeeklySummary } from "@/api/hooks";
import type { PlanEntry } from "@/api/types";
import { toISODate } from "@/lib/dates";
import { formatVolume, formatWeight, waterPresets } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { api } from "@/api/client";
import { Button, ButtonRow, Card, LinkText, ProgressBar, QueryState, Row, Screen, Text } from "@/ui";
import { AdSlot } from "@/ui/AdSlot";

export default function Today() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const refreshUser = useAuth((s) => s.refreshUser);
  const units = useAuth(selectUnits);
  const name = user?.name;
  const [resent, setResent] = useState(false);
  const today = toISODate();
  const dash = useDashboard();
  const plan = usePlan(today);
  const week = useWeeklySummary();
  const logWorkout = useCreateWorkout();
  const waterToday = useWaterToday();
  const addWater = useAddWater();
  const deleteWater = useDeleteWater();
  const lastWater = waterToday.data?.data[0]; // newest first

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
        params: { plan_item_id: item.id, name: item.title, calories: String(item.target_calories ?? ""), meal_type: item.category ?? "" },
      });
    }
  };

  return (
    <Screen>
      <Text variant="title">{name ? `Hi ${name}` : "Today"}</Text>
      {user && !user.email_confirmed ? (
        <Card>
          <Text variant="heading">Confirm your email</Text>
          <Text muted>Check {user.email} for a confirmation link. It lets you recover your account if you forget your password.</Text>
          {resent ? (
            <Text variant="caption">Sent. Check your inbox.</Text>
          ) : (
            <ButtonRow>
              <Button title="Resend email" variant="secondary" onPress={() => api.post("/auth/email_confirmation").then(() => setResent(true)).catch(() => {})} />
              <Button title="I confirmed" variant="secondary" onPress={() => void refreshUser()} />
            </ButtonRow>
          )}
        </Card>
      ) : null}
      <QueryState loading={dash.isPending} error={dash.error} onRetry={dash.refetch} />

      {d ? (
        <>
          <Card>
            <Row>
              <Text variant="heading">Calories</Text>
              <Text muted>{target ? `${Math.max(0, d.calories.remaining ?? 0)} left` : ""}</Text>
            </Row>
            <Text style={{ fontSize: 32, fontWeight: "700" }}>{consumed}<Text muted> / {target || "—"} kcal</Text></Text>
            <ProgressBar value={consumed} max={target} over={consumed > target && target > 0} />
            {target > 0 && consumed > target ? <Text variant="caption">{consumed - target} kcal over today — one day doesn't define your week.</Text> : null}
          </Card>

          <Card>
            <Row>
              <Text variant="heading">Water</Text>
              <Text muted>{d.water.target_ml ? `${Math.max(0, d.water.target_ml - d.water.consumed_ml)} ml to go` : ""}</Text>
            </Row>
            <Text style={{ fontSize: 28, fontWeight: "700" }}>{formatVolume(d.water.consumed_ml, units)}<Text muted> / {d.water.target_ml ? formatVolume(d.water.target_ml, units) : "—"}</Text></Text>
            <ProgressBar value={d.water.consumed_ml} max={d.water.target_ml ?? 0} />
            <ButtonRow>
              {waterPresets(units).map((pr) => <Button key={pr.label} title={pr.label} variant="secondary" onPress={() => addWater.mutate(pr.ml)} disabled={addWater.isPending} />)}
            </ButtonRow>
            {lastWater ? (
              <Pressable onPress={() => deleteWater.mutate(lastWater.id)} accessibilityRole="button">
                <LinkText>{`Undo last (${formatVolume(lastWater.amount_ml, units)})`}</LinkText>
              </Pressable>
            ) : null}
          </Card>

          <Row>
            <Card style={{ flex: 1 }}><Text variant="caption">Streak</Text><Text variant="heading">{d.streak_days} {d.streak_days === 1 ? "day" : "days"}</Text></Card>
            <Card style={{ flex: 1 }}><Text variant="caption">Workouts</Text><Text variant="heading">{d.workouts_done} today</Text></Card>
            <Card style={{ flex: 1 }}><Text variant="caption">Weight</Text><Text variant="heading">{formatWeight(d.weight.latest_kg, units)}</Text></Card>
          </Row>

          {d.weight.goal_type === "maintain" ? (
            <Card>
              <Text variant="caption">Goal</Text>
              <Text variant="heading">Maintain around {formatWeight(d.weight.start_kg, units)}</Text>
            </Card>
          ) : d.weight.progress_pct != null ? (
            <Card>
              <Text variant="caption">Progress to goal ({formatWeight(d.weight.start_kg, units)} → {formatWeight(d.weight.target_kg, units)})</Text>
              <ProgressBar value={d.weight.progress_pct} max={100} />
            </Card>
          ) : null}
        </>
      ) : null}

      <ButtonRow>
        <Button title="Log meal" onPress={() => router.push("/add-meal")} />
        <Button title="Log workout" variant="secondary" onPress={() => router.push("/add-workout")} />
      </ButtonRow>

      <Text variant="heading">Today's plan</Text>
      <QueryState loading={plan.isPending} error={plan.error} onRetry={plan.refetch} />
      {plan.data?.data.length === 0 ? (
        <Card><Text muted>Nothing planned for today.</Text><Button title="Set up your plan" variant="secondary" onPress={() => router.push("/plan")} /></Card>
      ) : null}
      {plan.data?.data.map((item) => (
        <Card key={item.id}>
          <Row>
            <Text style={{ flex: 1 }}>{item.time_of_day ? `${item.time_of_day}  ` : ""}{item.title}</Text>
            {item.status !== "pending" ? <Text variant="caption">{item.status === "done" ? "✓ Done" : "Skipped"}</Text> : null}
          </Row>
          {item.status === "pending" ? (
            item.kind === "meal" ? (
              <Button title="Log it" variant="secondary" onPress={() => act(item)} />
            ) : (
              <ButtonRow>
                <Button title="Done" onPress={() => logWorkout.mutate({ plan_item_id: item.id, workout_type: item.title, duration_min: item.target_duration_min, status: "done" })} />
                <Button title="Skip" variant="secondary" onPress={() => logWorkout.mutate({ plan_item_id: item.id, workout_type: item.title, status: "skipped" })} />
              </ButtonRow>
            )
          ) : null}
        </Card>
      ))}

      {week.data ? (
        <Card>
          <Text variant="heading">This week</Text>
          <Text muted>
            {week.data.days_logged} {week.data.days_logged === 1 ? "day" : "days"} logged · avg {week.data.avg_calories ?? "—"} kcal · {week.data.workouts_done} workouts
            {week.data.weight_change_kg != null ? ` · ${week.data.weight_change_kg > 0 ? "+" : ""}${formatWeight(week.data.weight_change_kg, units)}` : ""}
          </Text>
        </Card>
      ) : null}
      <AdSlot placement="today_bottom" />
    </Screen>
  );
}
