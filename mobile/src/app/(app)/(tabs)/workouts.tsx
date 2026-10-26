import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useDeleteWorkout, useWorkouts } from "@/api/hooks";
import type { WorkoutLog } from "@/api/types";
import { formatDay } from "@/lib/dates";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";

export default function Workouts() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const workouts = useWorkouts(14);
  const del = useDeleteWorkout();

  const confirmDelete = (w: WorkoutLog) =>
    Alert.alert(tr("screens.workouts.deleteTitle"), w.workout_type, [{ text: tr("screens.cancel"), style: "cancel" }, { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(w.id) }]);

  return (
    <Screen>
      <Button title={tr("screens.workouts.logAWorkout")} onPress={() => router.push("/add-workout")} />
      <QueryState loading={workouts.isPending} error={workouts.error} onRetry={workouts.refetch} />
      {workouts.data?.data.length === 0 ? <Text muted>{tr("screens.workouts.none")}</Text> : null}
      {workouts.data?.data.map((w) => (
        <Card key={w.id}>
          <Row>
            <Text style={{ flex: 1 }} onLongPress={() => confirmDelete(w)}>{w.workout_type}</Text>
            <Text muted>{w.status === "skipped" ? tr("screens.workouts.skipped") : w.duration_min ? tr("screens.workouts.min", { n: w.duration_min }) : tr("screens.workouts.done")}</Text>
          </Row>
          <Text variant="caption">{formatDay(w.performed_on)}</Text>
        </Card>
      ))}
    </Screen>
  );
}
