import { useRouter } from "expo-router";
import { useState } from "react";

import { useCreateWorkout } from "@/api/hooks";
import type { WorkoutStatus } from "@/api/types";
import { errorMessage, fieldErrors, parseNumber } from "@/lib/forms";
import { Button, ErrorText, Screen, Segmented, TextField } from "@/ui";

const QUICK = ["Run", "Walk", "Strength", "Cycling", "Yoga"].map((v) => ({ value: v, label: v }));

export default function AddWorkout() {
  const router = useRouter();
  const create = useCreateWorkout();
  const [type, setType] = useState("");
  const [duration, setDuration] = useState("");
  const [status, setStatus] = useState<WorkoutStatus>("done");
  const fe = fieldErrors(create.error);

  const submit = () =>
    create.mutate(
      { workout_type: type.trim(), duration_min: parseNumber(duration) ?? null, status },
      { onSuccess: () => router.back() },
    );

  return (
    <Screen>
      <Segmented value={QUICK.some((q) => q.value === type) ? type : null} onChange={setType} options={QUICK} />
      <TextField label="Workout" value={type} onChangeText={setType} autoCapitalize="sentences" error={fe.workout_type} />
      <TextField label="Duration (min)" value={duration} onChangeText={setDuration} keyboardType="number-pad" error={fe.duration_min} />
      <Segmented<WorkoutStatus> value={status} onChange={setStatus} options={[{ value: "done", label: "Done" }, { value: "skipped", label: "Skipped" }]} />
      {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
      <Button title="Save workout" onPress={submit} loading={create.isPending} disabled={!type.trim()} />
    </Screen>
  );
}
