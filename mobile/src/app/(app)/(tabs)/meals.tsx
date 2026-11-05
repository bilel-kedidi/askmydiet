import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useDashboard, useDeleteMeal, useMeals, useUpdateMeal } from "@/api/hooks";
import type { MealLog, MealType } from "@/api/types";
import { formatDay, toISODate } from "@/lib/dates";
import { favoriteMeals } from "@/lib/meals";
import { Button, Card, ProgressBar, QueryState, Row, Screen, Text, spacing, useTheme } from "@/ui";
import { AuthImage } from "@/ui/AuthImage";
import { Pressable, ScrollView, View } from "react-native";

const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
const TYPE_ICON: Record<MealType, keyof typeof Ionicons.glyphMap> = {
  breakfast: "cafe-outline",
  lunch: "restaurant-outline",
  dinner: "moon-outline",
  snack: "nutrition-outline",
};

const sum = (items: MealLog[], pick: (m: MealLog) => number | null | undefined) => items.reduce((s, m) => s + (pick(m) ?? 0), 0);
const typeOf = (m: MealLog): MealType => (MEAL_ORDER.includes(m.meal_type) ? m.meal_type : "snack");

export default function Meals() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const t = useTheme();
  const today = toISODate();
  const meals = useMeals(7);
  const history = useMeals(30);
  const dashboard = useDashboard();
  const favorites = favoriteMeals(history.data?.data ?? []);
  const del = useDeleteMeal();
  const update = useUpdateMeal();
  const [movingId, setMovingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const groups = new Map<string, MealLog[]>();
  meals.data?.data.forEach((m) => groups.set(m.eaten_on, [...(groups.get(m.eaten_on) ?? []), m]));
  if (meals.data && !groups.has(today)) groups.set(today, []);
  const days = [...groups.entries()].sort(([a], [b]) => b.localeCompare(a));
  const todayItems = groups.get(today) ?? [];
  const calTarget = dashboard.data?.calories.target ?? null;
  const macroTargets = dashboard.data?.macros.targets ?? null;

  const confirmDelete = (m: MealLog) =>
    Alert.alert(tr("screens.meals.deleteTitle"), m.name, [{ text: tr("screens.cancel"), style: "cancel" }, { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(m.id) }]);

  const addTo = (type: MealType, day: string) =>
    router.push({ pathname: "/add-meal", params: { meal_type: type, ...(day !== today && { date: day }) } });

  const macros = [
    { key: "protein", value: sum(todayItems, (m) => m.protein_g), target: macroTargets?.protein_g, color: t.protein },
    { key: "carbs", value: sum(todayItems, (m) => m.carbs_g), target: macroTargets?.carbs_g, color: t.carbs },
    { key: "fat", value: sum(todayItems, (m) => m.fat_g), target: macroTargets?.fat_g, color: t.fat },
  ] as const;

  const trash = (m: MealLog) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${tr("screens.delete")}: ${m.name}`} hitSlop={8} onPress={() => confirmDelete(m)}>
      <Ionicons name="trash-outline" size={20} color={t.danger as string} />
    </Pressable>
  );

  const mealRow = (m: MealLog, type: MealType) => (
    <View key={m.id} style={{ gap: spacing.xs }}>
      <Row>
        {m.photo_path ? <AuthImage path={m.photo_path} style={{ width: 48, height: 48, borderRadius: 8 }} /> : null}
        <View style={{ flex: 1 }}>
          <Text onLongPress={() => setMovingId(movingId === m.id ? null : m.id)} accessibilityHint={tr("screens.meals.moveHint")}>{m.name}</Text>
          {m.calorie_source === "estimated" ? <Text variant="caption">{tr("screens.meals.estimated")}</Text> : null}
        </View>
        <Text muted>{m.calorie_source === "estimated" ? "~" : ""}{m.calories}</Text>
        {trash(m)}
      </Row>
      {movingId === m.id ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <Text variant="caption">{tr("screens.meals.moveTo")}</Text>
          {MEAL_ORDER.filter((o) => o !== type).map((o) => (
            <Pressable
              key={o}
              accessibilityRole="button"
              onPress={() => { setMovingId(null); update.mutate({ id: m.id, meal_type: o }); }}
              style={{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}
            >
              <Text>{tr(`screens.mealType.${o}`)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  const dayBody = (day: string, items: MealLog[]) =>
    MEAL_ORDER.map((type) => {
      const section = items.filter((m) => typeOf(m) === type);
      if (!section.length && day !== today) return null;
      const label = tr(`screens.mealType.${type}`);
      return (
        <View key={type} style={{ gap: spacing.xs }}>
          <Row>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <Ionicons name={TYPE_ICON[type]} size={16} color={t.muted as string} />
              <Text variant="caption">{label}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              {section.length ? <Text variant="caption">{sum(section, (m) => m.calories)} {tr("screens.kcal")}</Text> : null}
              {section.length ? (
                <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.meals.add", { type: label })} hitSlop={8} onPress={() => addTo(type, day)}>
                  <Ionicons name="add-circle-outline" size={22} color={t.primary as string} />
                </Pressable>
              ) : null}
            </View>
          </Row>
          {section.length ? section.map((m) => mealRow(m, type)) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => addTo(type, day)}
              style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: t.border }}
            >
              <Ionicons name="add" size={16} color={t.muted as string} />
              <Text variant="caption">{tr("screens.meals.add", { type: label })}</Text>
            </Pressable>
          )}
        </View>
      );
    });

  return (
    <Screen footer={<Button title={tr("screens.meals.logAMeal")} onPress={() => router.push("/add-meal")} />}>
      <QueryState loading={meals.isPending} error={meals.error} onRetry={meals.refetch} />
      {meals.data ? (
        <Card>
          <Text variant="caption">{formatDay(today)}</Text>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.xs }}>
            <Text variant="title">{sum(todayItems, (m) => m.calories)}</Text>
            <Text muted>{calTarget ? tr("screens.meals.ofTarget", { n: calTarget }) : tr("screens.kcal")}</Text>
          </View>
          {todayItems.length ? (
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              {macros.map((x) => (
                <View key={x.key} style={{ flex: 1, gap: 4 }}>
                  <Text variant="caption">{tr(`screens.today.${x.key}`)} {Math.round(x.value)} g</Text>
                  {x.target ? <ProgressBar value={x.value} max={x.target} color={x.color as string} /> : null}
                </View>
              ))}
            </View>
          ) : (
            <View style={{ gap: spacing.xs }}>
              <Text>{tr("screens.meals.emptyTitle")}</Text>
              <Text variant="caption">{tr("screens.meals.emptyBody")}</Text>
            </View>
          )}
        </Card>
      ) : null}
      {favorites.length ? (
        <View style={{ gap: spacing.xs }}>
          <Text variant="caption">{tr("screens.meals.logAgain")}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {favorites.map((f) => (
              <Pressable
                key={`${f.name}|${f.calories}`}
                accessibilityRole="button"
                accessibilityLabel={`${tr("screens.meals.logAgain")}: ${f.name}, ${f.calories} ${tr("screens.kcal")}`}
                onPress={() => router.push({ pathname: "/add-meal", params: { name: f.name, calories: String(f.calories), meal_type: f.meal_type, ...(f.protein_g != null && { protein_g: String(f.protein_g) }), ...(f.carbs_g != null && { carbs_g: String(f.carbs_g) }), ...(f.fat_g != null && { fat_g: String(f.fat_g) }) } })}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}
              >
                <Ionicons name="add" size={16} color={t.primary as string} />
                <View>
                  <Text>{f.name}</Text>
                  <Text variant="caption">{f.calories} {tr("screens.kcal")}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {days.map(([day, items]) => {
        const open = day === today || !!expanded[day];
        const header = (
          <Row>
            <Text variant="heading">{formatDay(day)}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <Text muted>{sum(items, (m) => m.calories)} {tr("screens.kcal")}</Text>
              {day !== today ? <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={t.muted as string} /> : null}
            </View>
          </Row>
        );
        return (
          <Card key={day}>
            {day === today ? header : (
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setExpanded((e) => ({ ...e, [day]: !e[day] }))}>
                {header}
              </Pressable>
            )}
            {open ? dayBody(day, items) : null}
          </Card>
        );
      })}
      {todayItems.length ? <Text variant="caption">{tr("screens.meals.moveHint")}</Text> : null}
    </Screen>
  );
}
