import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useDeleteWorkout, useWorkouts } from "@/api/hooks";
import type { WorkoutLog } from "@/api/types";
import { addDays, formatDay, startOfWeek, toISODate } from "@/lib/dates";
import { Button, Card, QueryState, Row, Screen, Text, spacing, useTheme } from "@/ui";
import { Pressable, ScrollView, View } from "react-native";

type IconName = keyof typeof Ionicons.glyphMap;
const KINDS: { key: string; icon: IconName }[] = [
  { key: "run", icon: "walk-outline" },
  { key: "walk", icon: "footsteps-outline" },
  { key: "strength", icon: "barbell-outline" },
  { key: "cycling", icon: "bicycle-outline" },
  { key: "yoga", icon: "body-outline" },
  { key: "openGym", icon: "business-outline" },
];

const sum = (items: WorkoutLog[], pick: (w: WorkoutLog) => number | null | undefined) => items.reduce((s, w) => s + (pick(w) ?? 0), 0);
const isDone = (w: WorkoutLog) => w.status !== "skipped";

export default function Workouts() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const t = useTheme();
  const workouts = useWorkouts(30);
  const del = useDeleteWorkout();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const today = toISODate();
  const yesterday = addDays(today, -1);
  const weekStart = startOfWeek(today);
  const list = workouts.data?.data ?? [];

  // Workouts are stored under the label the user picked, so match icons against today's labels.
  const iconFor = (type: string): IconName =>
    KINDS.find((k) => tr(`forms.addWorkout.${k.key}`).toLowerCase() === type.trim().toLowerCase())?.icon ?? "fitness-outline";

  const confirmDelete = (w: WorkoutLog) =>
    Alert.alert(tr("screens.workouts.deleteTitle"), w.workout_type, [{ text: tr("screens.cancel"), style: "cancel" }, { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(w.id) }]);

  const logWorkout = (params?: { type: string; duration?: number | null }) =>
    router.push({ pathname: "/add-workout", params: params ? { type: params.type, ...(params.duration != null && { duration: String(params.duration) }) } : {} });

  const thisWeek = list.filter((w) => w.performed_on >= weekStart && isDone(w));
  const burned = sum(thisWeek, (w) => w.calories_burned);

  const recentTypes = [...new Map(list.map((w) => [w.workout_type.trim().toLowerCase(), w])).values()].slice(0, 6);

  const byDay = new Map<string, WorkoutLog[]>();
  list.forEach((w) => byDay.set(w.performed_on, [...(byDay.get(w.performed_on) ?? []), w]));
  const recentDays = [today, yesterday].filter((d) => byDay.has(d));
  const olderWeeks = new Map<string, string[]>();
  [...byDay.keys()].filter((d) => d < yesterday).sort().reverse().forEach((d) => {
    const wk = startOfWeek(d);
    olderWeeks.set(wk, [...(olderWeeks.get(wk) ?? []), d]);
  });

  const workoutRow = (w: WorkoutLog) => {
    const skipped = !isDone(w);
    return (
      <Row key={w.id}>
        <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: skipped ? t.track : t.tint }}>
          <Ionicons name={iconFor(w.workout_type)} size={18} color={(skipped ? t.muted : t.primary) as string} />
        </View>
        <View style={{ flex: 1 }}>
          <Text>{w.workout_type}</Text>
          <Text variant="caption">
            {skipped ? tr("screens.workouts.skipped") : [w.duration_min ? tr("screens.workouts.min", { n: w.duration_min }) : tr("screens.workouts.done"), w.calories_burned ? `~${w.calories_burned} ${tr("screens.kcal")}` : null].filter(Boolean).join(" · ")}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${tr("screens.delete")}: ${w.workout_type}`} hitSlop={8} onPress={() => confirmDelete(w)}>
          <Ionicons name="trash-outline" size={20} color={t.danger as string} />
        </Pressable>
      </Row>
    );
  };

  const dayBlock = (day: string) => {
    const items = byDay.get(day) ?? [];
    return (
      <View key={day} style={{ gap: spacing.xs }}>
        <Row>
          <Text variant="heading">{formatDay(day)}</Text>
          <Text muted>{tr("screens.workouts.min", { n: sum(items.filter(isDone), (w) => w.duration_min) })}</Text>
        </Row>
        {items.map(workoutRow)}
      </View>
    );
  };

  return (
    <Screen footer={<Button title={tr("screens.workouts.logAWorkout")} onPress={() => logWorkout()} />}>
      <QueryState loading={workouts.isPending} error={workouts.error} onRetry={workouts.refetch} />
      {workouts.data ? (
        list.length === 0 ? (
          <Card>
            <Text variant="caption">{tr("screens.workouts.thisWeek")}</Text>
            <Text variant="heading">{tr("screens.workouts.emptyTitle")}</Text>
            <Text variant="caption">{tr("screens.workouts.emptyBody")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
              {KINDS.map((k) => {
                const label = tr(`forms.addWorkout.${k.key}`);
                return (
                  <Pressable
                    key={k.key}
                    accessibilityRole="button"
                    onPress={() => logWorkout({ type: label })}
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}
                  >
                    <Ionicons name={k.icon} size={16} color={t.primary as string} />
                    <Text>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ) : (
          <>
            <Card>
              <Text variant="caption">{tr("screens.workouts.thisWeek")}</Text>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                {[
                  { n: thisWeek.length, label: tr("screens.workouts.sessions") },
                  { n: sum(thisWeek, (w) => w.duration_min), label: tr("screens.workouts.minutes") },
                  ...(burned > 0 ? [{ n: burned, label: tr("screens.workouts.kcalBurned") }] : []),
                ].map((x) => (
                  <View key={x.label} style={{ flex: 1, padding: spacing.sm, borderRadius: 10, backgroundColor: t.bg }}>
                    <Text variant="heading">{x.n}</Text>
                    <Text variant="caption">{x.label}</Text>
                  </View>
                ))}
              </View>
            </Card>
            <View style={{ gap: spacing.xs }}>
              <Text variant="caption">{tr("screens.workouts.logAgain")}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                {recentTypes.map((w) => (
                  <Pressable
                    key={w.workout_type}
                    accessibilityRole="button"
                    accessibilityLabel={`${tr("screens.workouts.logAgain")}: ${w.workout_type}`}
                    onPress={() => logWorkout({ type: w.workout_type, duration: w.duration_min })}
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}
                  >
                    <Ionicons name="add" size={16} color={t.primary as string} />
                    <Text>{w.workout_type}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            {recentDays.length ? <Card>{recentDays.map(dayBlock)}</Card> : null}
            {[...olderWeeks.entries()].map(([wk, days]) => {
              const items = days.flatMap((d) => byDay.get(d) ?? []);
              const open = !!expanded[wk];
              return (
                <Card key={wk}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setExpanded((e) => ({ ...e, [wk]: !e[wk] }))}>
                    <Row>
                      <Text variant="heading">{tr("screens.workouts.weekOf", { date: formatDay(wk) })}</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                        <Text muted>{tr("screens.workouts.min", { n: sum(items.filter(isDone), (w) => w.duration_min) })}</Text>
                        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={t.muted as string} />
                      </View>
                    </Row>
                  </Pressable>
                  {open ? days.map(dayBlock) : null}
                </Card>
              );
            })}
          </>
        )
      ) : null}
    </Screen>
  );
}
