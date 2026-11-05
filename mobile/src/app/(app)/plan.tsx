import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Switch, View } from "react-native";

import { usePlanItems, useUpdatePlanItem } from "@/api/hooks";
import type { PlanItem } from "@/api/types";
import { weekdayShort } from "@/lib/dates";
import { Button, Card, GradientFill, QueryState, Row, Screen, Text, spacing, useTheme } from "@/ui";

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first; values follow JS (0 = Sunday)
const QUICK = [
  { icon: "cafe-outline", kind: "meal", type: "breakfast", time: "08:00" },
  { icon: "restaurant-outline", kind: "meal", type: "lunch", time: "12:30" },
  { icon: "moon-outline", kind: "meal", type: "dinner", time: "19:30" },
  { icon: "barbell-outline", kind: "workout", type: "workout", time: "18:00" },
] as const;

export default function Plan() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const t = useTheme();
  const items = usePlanItems();
  const update = useUpdatePlanItem();
  const [selected, setSelected] = useState(new Date().getDay());

  const all = items.data?.data ?? [];
  const forDay = all
    .filter((i) => i.days_of_week.includes(selected))
    .sort((a, b) => (a.time_of_day ?? "99:99").localeCompare(b.time_of_day ?? "99:99"));
  const planned = forDay.filter((i) => i.active);
  const kcal = planned.reduce((s, i) => s + (i.kind === "meal" ? (i.target_calories ?? 0) : 0), 0);
  const dayName = new Date(2024, 0, 7 + selected).toLocaleDateString(undefined, { weekday: "long" });

  const quickLabel = (type: string) => (type === "workout" ? tr("forms.plan.workout") : tr(`screens.mealType.${type}`));
  const daysLabel = (i: PlanItem) => (i.days_of_week.length === 7 ? tr("common.everyDay") : [...i.days_of_week].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(weekdayShort).join(", "));
  const caption = (i: PlanItem) =>
    [
      i.kind === "meal" ? tr("forms.plan.meal") : tr("forms.plan.workout"),
      i.kind === "meal" && i.target_calories ? `${i.target_calories} ${tr("screens.kcal")}` : null,
      i.kind === "workout" && i.target_duration_min ? tr("forms.plan.min", { n: i.target_duration_min }) : null,
      daysLabel(i),
      i.active ? null : tr("forms.plan.paused"),
    ].filter(Boolean).join(" · ");

  return (
    <Screen footer={<Button title={tr("forms.plan.addItem")} onPress={() => router.push({ pathname: "/plan-item", params: { day: String(selected) } })} />}>
      <Text muted>{tr("forms.plan.intro")}</Text>
      <QueryState loading={items.isPending} error={items.error} onRetry={items.refetch} />
      {items.data && all.length === 0 ? (
        <Card>
          <Text variant="heading">{tr("forms.plan.emptyTitle")}</Text>
          <Text variant="caption">{tr("forms.plan.emptyBody")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {QUICK.map((q) => (
              <Pressable
                key={q.type}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/plan-item", params: { kind: q.kind, title: quickLabel(q.type), time: q.time } })}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}
              >
                <Ionicons name={q.icon} size={16} color={t.primary as string} />
                <Text>{quickLabel(q.type)} {q.time}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
      {all.length ? (
        <>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {WEEK.map((d) => {
              const on = d === selected;
              const has = all.some((i) => i.days_of_week.includes(d));
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={new Date(2024, 0, 7 + d).toLocaleDateString(undefined, { weekday: "long" })}
                  onPress={() => setSelected(d)}
                  style={{ width: 44, height: 56, borderRadius: 22, alignItems: "center", justifyContent: "center", gap: 4, overflow: "hidden" }}
                >
                  {on ? <GradientFill /> : null}
                  <Text style={{ fontWeight: "700", color: on ? "#FFFFFF" : t.text }}>{weekdayShort(d)}</Text>
                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: has ? (on ? "#FFFFFF" : t.selectedBorder) : "transparent" }} />
                </Pressable>
              );
            })}
          </View>
          <Row>
            <Text variant="heading">{dayName}</Text>
            {planned.length ? <Text variant="caption">{[tr("forms.plan.planned", { n: planned.length }), kcal ? tr("forms.plan.kcalPlanned", { n: kcal }) : null].filter(Boolean).join(" · ")}</Text> : null}
          </Row>
          {forDay.length ? (
            <Card>
              {forDay.map((i) => (
                <Row key={i.id} style={{ opacity: i.active ? 1 : 0.55 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${tr("forms.edit")}: ${i.title}`}
                    onPress={() => router.push({ pathname: "/plan-item", params: { id: i.id } })}
                    style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm }}
                  >
                    <Text variant="caption" style={{ width: 42 }}>{i.time_of_day ?? "--:--"}</Text>
                    <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: t.tint }}>
                      <Ionicons name={i.kind === "meal" ? "restaurant-outline" : "barbell-outline"} size={18} color={t.primary as string} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text>{i.title}</Text>
                      <Text variant="caption">{caption(i)}</Text>
                    </View>
                  </Pressable>
                  <Switch
                    value={i.active}
                    onValueChange={(active) => update.mutate({ id: i.id, active })}
                    accessibilityLabel={`${tr("forms.planItem.active")}: ${i.title}`}
                    trackColor={{ true: t.primary as string }}
                    thumbColor="#FFFFFF"
                  />
                </Row>
              ))}
            </Card>
          ) : (
            <Card>
              <Text variant="heading">{tr("forms.plan.emptyDay")}</Text>
              <Text variant="caption">{tr("forms.plan.emptyDayBody")}</Text>
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}
