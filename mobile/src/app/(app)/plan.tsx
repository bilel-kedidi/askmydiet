import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { usePlanItems } from "@/api/hooks";
import { weekdayShort } from "@/lib/dates";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";


export default function Plan() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const items = usePlanItems();

  return (
    <Screen>
      <Text muted>{tr("forms.plan.intro")}</Text>
      <Button title={tr("forms.plan.addItem")} onPress={() => router.push("/plan-item")} />
      <QueryState loading={items.isPending} error={items.error} onRetry={items.refetch} />
      {items.data?.data.map((item) => (
        <Card key={item.id}>
          <Row>
            <Text style={{ flex: 1, opacity: item.active ? 1 : 0.5 }}>{item.time_of_day ?? "--:--"}  {item.title}</Text>
            <Button title={tr("forms.edit")} variant="secondary" onPress={() => router.push({ pathname: "/plan-item", params: { id: item.id } })} />
          </Row>
          <Text variant="caption">
            {item.kind === "meal" ? tr("forms.plan.meal") : tr("forms.plan.workout")} · {item.days_of_week.length === 7 ? tr("common.everyDay") : item.days_of_week.map((d) => weekdayShort(d)).join(", ")}
            {item.target_calories ? ` · ${item.target_calories} ${tr("screens.kcal")}` : ""}{item.target_duration_min ? ` · ${tr("forms.plan.min", { n: item.target_duration_min })}` : ""}
            {item.active ? "" : ` · ${tr("forms.plan.paused")}`}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}
