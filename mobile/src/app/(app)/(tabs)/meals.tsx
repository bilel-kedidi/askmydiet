import { useRouter } from "expo-router";
import { Alert } from "react-native";

import { useDeleteMeal, useMeals } from "@/api/hooks";
import type { MealLog } from "@/api/types";
import { formatDay } from "@/lib/dates";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";
import { AdSlot } from "@/ui/AdSlot";
import { AuthImage } from "@/ui/AuthImage";
import { View } from "react-native";

export default function Meals() {
  const router = useRouter();
  const meals = useMeals(7);
  const del = useDeleteMeal();

  const groups = new Map<string, MealLog[]>();
  meals.data?.data.forEach((m) => groups.set(m.eaten_on, [...(groups.get(m.eaten_on) ?? []), m]));

  const confirmDelete = (m: MealLog) =>
    Alert.alert("Delete meal?", m.name, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => del.mutate(m.id) }]);

  return (
    <Screen>
      <Button title="Log a meal" onPress={() => router.push("/add-meal")} />
      <QueryState loading={meals.isPending} error={meals.error} onRetry={meals.refetch} />
      {meals.data && groups.size === 0 ? <Text muted>No meals logged in the last 7 days.</Text> : null}
      {[...groups.entries()].map(([day, items]) => (
        <Card key={day}>
          <Row>
            <Text variant="heading">{formatDay(day)}</Text>
            <Text muted>{items.reduce((s, m) => s + m.calories, 0)} kcal</Text>
          </Row>
          {items.map((m) => (
            <Row key={m.id}>
              {m.photo_path ? <AuthImage path={m.photo_path} style={{ width: 48, height: 48, borderRadius: 8 }} /> : null}
              <View style={{ flex: 1 }}>
                <Text onLongPress={() => confirmDelete(m)} accessibilityHint="Long press to delete">{m.name}</Text>
                <Text variant="caption">{m.meal_type}{m.calorie_source === "estimated" ? " · estimated" : ""}</Text>
              </View>
              <Text muted>{m.calorie_source === "estimated" ? "~" : ""}{m.calories}</Text>
            </Row>
          ))}
        </Card>
      ))}
      {groups.size ? <Text variant="caption">Long-press a meal to delete it.</Text> : null}
      <AdSlot placement="meals_bottom" />
    </Screen>
  );
}
