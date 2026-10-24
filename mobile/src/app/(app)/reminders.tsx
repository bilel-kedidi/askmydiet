import { useRouter } from "expo-router";
import { Switch } from "react-native";

import { useReminders, useUpdateReminder } from "@/api/hooks";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";

import { DAY_LABELS } from "./plan";

export const KIND_LABELS = { meal: "Meal", workout: "Workout", weigh_in: "Weigh-in", water: "Water" } as const;

export default function Reminders() {
  const router = useRouter();
  const reminders = useReminders();
  const update = useUpdateReminder();

  return (
    <Screen>
      <Text muted>Push notifications sent at these times (your phone's time zone). Needs notifications allowed on a real device.</Text>
      <Button title="Add reminder" onPress={() => router.push("/reminder-item")} />
      <QueryState loading={reminders.isPending} error={reminders.error} onRetry={reminders.refetch} />
      {reminders.data?.data.map((r) => (
        <Card key={r.id}>
          <Row>
            <Text style={{ flex: 1 }}>{r.local_time}  {r.title || KIND_LABELS[r.kind]}</Text>
            <Switch value={r.enabled} onValueChange={(enabled) => update.mutate({ id: r.id, enabled })} accessibilityLabel={`${r.title || KIND_LABELS[r.kind]} enabled`} />
          </Row>
          <Row>
            <Text variant="caption">{r.days_of_week.length === 7 ? "Every day" : r.days_of_week.map((d) => DAY_LABELS[d]).join(", ")}</Text>
            <Button title="Edit" variant="secondary" onPress={() => router.push({ pathname: "/reminder-item", params: { id: r.id } })} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
