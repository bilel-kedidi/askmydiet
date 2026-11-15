import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Switch } from "react-native";

import { useReminders, useUpdateReminder } from "@/api/hooks";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";

import { weekdayShort } from "@/lib/dates";

export default function Reminders() {
  const { t: tr } = useTranslation();
  const kindLabel = (k: "meal" | "workout" | "weigh_in" | "water") => tr(`forms.reminders.${k}`);
  const router = useRouter();
  const reminders = useReminders();
  const update = useUpdateReminder();

  return (
    <Screen>
      <Text muted>{tr("forms.reminders.intro")}</Text>
      <Button title={tr("forms.reminders.add")} onPress={() => router.push("/reminder-item")} />
      <QueryState loading={reminders.isPending} error={reminders.error} onRetry={reminders.refetch} />
      {reminders.data?.data.map((r) => (
        <Card key={r.id}>
          <Row>
            <Text style={{ flex: 1 }}>{r.local_time}  {r.title || (r.meal_type ? tr(`screens.mealType.${r.meal_type}`) : kindLabel(r.kind))}</Text>
            <Switch value={r.enabled} onValueChange={(enabled) => update.mutate({ id: r.id, enabled })} accessibilityLabel={tr("forms.reminders.enabled", { title: r.title || (r.meal_type ? tr(`screens.mealType.${r.meal_type}`) : kindLabel(r.kind)) })} />
          </Row>
          <Row>
            <Text variant="caption">{r.days_of_week.length === 7 ? tr("common.everyDay") : r.days_of_week.map((d) => weekdayShort(d)).join(", ")}</Text>
            <Button title={tr("forms.edit")} variant="secondary" onPress={() => router.push({ pathname: "/reminder-item", params: { id: r.id } })} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
