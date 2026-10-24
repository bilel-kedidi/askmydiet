import { useRouter } from "expo-router";
import { Alert } from "react-native";

import { useDeleteWorkout, useWorkouts } from "@/api/hooks";
import type { WorkoutLog } from "@/api/types";
import { formatDay } from "@/lib/dates";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";

export default function Workouts() {
  const router = useRouter();
  const workouts = useWorkouts(14);
  const del = useDeleteWorkout();

  const confirmDelete = (w: WorkoutLog) =>
    Alert.alert("Delete workout?", w.workout_type, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => del.mutate(w.id) }]);

  return (
    <Screen>
      <Button title="Log a workout" onPress={() => router.push("/add-workout")} />
      <QueryState loading={workouts.isPending} error={workouts.error} onRetry={workouts.refetch} />
      {workouts.data?.data.length === 0 ? <Text muted>No workouts in the last 14 days.</Text> : null}
      {workouts.data?.data.map((w) => (
        <Card key={w.id}>
          <Row>
            <Text style={{ flex: 1 }} onLongPress={() => confirmDelete(w)}>{w.workout_type}</Text>
            <Text muted>{w.status === "skipped" ? "Skipped" : w.duration_min ? `${w.duration_min} min` : "Done"}</Text>
          </Row>
          <Text variant="caption">{formatDay(w.performed_on)}</Text>
        </Card>
      ))}
    </Screen>
  );
}
