import { useRouter } from "expo-router";
import { Alert } from "react-native";

import { useDeleteWeighIn, useProfile, useWeighIns } from "@/api/hooks";
import type { WeighIn } from "@/api/types";
import { formatDay } from "@/lib/dates";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";
import { LineChart } from "@/ui/LineChart";

const dayNumber = (iso: string) => Math.round(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);

export default function Weight() {
  const router = useRouter();
  const weighIns = useWeighIns();
  const profile = useProfile();
  const del = useDeleteWeighIn();

  const list = weighIns.data?.data ?? []; // newest first
  const points = [...list].reverse().map((w) => ({ x: dayNumber(w.measured_on), y: w.weight_kg }));

  const confirmDelete = (w: WeighIn) =>
    Alert.alert("Delete weigh-in?", `${w.weight_kg} kg · ${formatDay(w.measured_on)}`, [
      { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => del.mutate(w.id) },
    ]);

  return (
    <Screen>
      <Button title="Log weight" onPress={() => router.push("/add-weight")} />
      <QueryState loading={weighIns.isPending} error={weighIns.error} onRetry={weighIns.refetch} />
      {points.length > 0 ? (
        <Card>
          <LineChart points={points} target={profile.data?.target_weight_kg} />
          {profile.data?.target_weight_kg ? <Text variant="caption">Dashed line: target {profile.data.target_weight_kg} kg</Text> : null}
        </Card>
      ) : null}
      {weighIns.data && list.length === 0 ? <Text muted>No weigh-ins yet.</Text> : null}
      {list.map((w) => (
        <Row key={w.id}>
          <Text onLongPress={() => confirmDelete(w)}>{formatDay(w.measured_on)}</Text>
          <Text muted>{w.weight_kg} kg</Text>
        </Row>
      ))}
    </Screen>
  );
}
