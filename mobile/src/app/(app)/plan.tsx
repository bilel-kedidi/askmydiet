import { useRouter } from "expo-router";

import { usePlanItems } from "@/api/hooks";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function Plan() {
  const router = useRouter();
  const items = usePlanItems();

  return (
    <Screen>
      <Text muted>Your plan repeats weekly. Items show up on Today for the days you pick.</Text>
      <Button title="Add item" onPress={() => router.push("/plan-item")} />
      <QueryState loading={items.isPending} error={items.error} onRetry={items.refetch} />
      {items.data?.data.map((item) => (
        <Card key={item.id}>
          <Row>
            <Text style={{ flex: 1, opacity: item.active ? 1 : 0.5 }}>{item.time_of_day ?? "--:--"}  {item.title}</Text>
            <Button title="Edit" variant="secondary" onPress={() => router.push({ pathname: "/plan-item", params: { id: item.id } })} />
          </Row>
          <Text variant="caption">
            {item.kind === "meal" ? "Meal" : "Workout"} · {item.days_of_week.length === 7 ? "Every day" : item.days_of_week.map((d) => DAY_LABELS[d]).join(", ")}
            {item.target_calories ? ` · ${item.target_calories} kcal` : ""}{item.target_duration_min ? ` · ${item.target_duration_min} min` : ""}
            {item.active ? "" : " · paused"}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}
