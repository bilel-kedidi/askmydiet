import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useDeleteMeal, useMeals } from "@/api/hooks";
import type { MealLog } from "@/api/types";
import { formatDay } from "@/lib/dates";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";
import { AdSlot } from "@/ui/AdSlot";
import { AuthImage } from "@/ui/AuthImage";
import { View } from "react-native";

export default function Meals() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const meals = useMeals(7);
  const del = useDeleteMeal();

  const groups = new Map<string, MealLog[]>();
  meals.data?.data.forEach((m) => groups.set(m.eaten_on, [...(groups.get(m.eaten_on) ?? []), m]));

  const confirmDelete = (m: MealLog) =>
    Alert.alert(tr("screens.meals.deleteTitle"), m.name, [{ text: tr("screens.cancel"), style: "cancel" }, { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(m.id) }]);

  return (
    <Screen>
      <Button title={tr("screens.meals.logAMeal")} onPress={() => router.push("/add-meal")} />
      <QueryState loading={meals.isPending} error={meals.error} onRetry={meals.refetch} />
      {meals.data && groups.size === 0 ? <Text muted>{tr("screens.meals.none")}</Text> : null}
      {[...groups.entries()].map(([day, items]) => (
        <Card key={day}>
          <Row>
            <Text variant="heading">{formatDay(day)}</Text>
            <Text muted>{items.reduce((s, m) => s + m.calories, 0)} {tr("screens.kcal")}</Text>
          </Row>
          {items.map((m) => (
            <Row key={m.id}>
              {m.photo_path ? <AuthImage path={m.photo_path} style={{ width: 48, height: 48, borderRadius: 8 }} /> : null}
              <View style={{ flex: 1 }}>
                <Text onLongPress={() => confirmDelete(m)} accessibilityHint={tr("screens.meals.longPressHint")}>{m.name}</Text>
                <Text variant="caption">{tr(`screens.mealType.${m.meal_type}`, { defaultValue: m.meal_type })}{m.calorie_source === "estimated" ? ` · ${tr("screens.meals.estimated")}` : ""}</Text>
              </View>
              <Text muted>{m.calorie_source === "estimated" ? "~" : ""}{m.calories}</Text>
            </Row>
          ))}
        </Card>
      ))}
      {groups.size ? <Text variant="caption">{tr("screens.meals.longPressNote")}</Text> : null}
      <AdSlot placement="meals_bottom" />
    </Screen>
  );
}
