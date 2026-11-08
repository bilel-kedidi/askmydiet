import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreateWorkout } from "@/api/hooks";
import type { WorkoutStatus } from "@/api/types";
import { errorMessage, fieldErrors, parseNumber } from "@/lib/forms";
import { Button, ErrorText, Screen, Segmented, TextField } from "@/ui";

export default function AddWorkout() {
  const { t: tr } = useTranslation();
  const QUICK = ["run", "walk", "strength", "cycling", "yoga", "openGym"].map((k) => ({ value: tr(`forms.addWorkout.${k}`), label: tr(`forms.addWorkout.${k}`) }));
  const router = useRouter();
  const { date, type: presetType, duration: presetDuration, next } = useLocalSearchParams<{ date?: string; type?: string; duration?: string; next?: string }>(); // date is set when logging for another day than today; type/duration prefill from the Workouts shortcuts
  const create = useCreateWorkout();
  const [type, setType] = useState(presetType ?? "");
  const [duration, setDuration] = useState(presetDuration ?? "");
  const [status, setStatus] = useState<WorkoutStatus>("done");
  const fe = fieldErrors(create.error);

  const submit = () =>
    create.mutate(
      { workout_type: type.trim(), duration_min: parseNumber(duration) ?? null, status, ...(date ? { performed_on: date } : {}) },
      { onSuccess: () => (next === "workouts" ? router.replace("/workouts") : router.back()) }, // from Today, land on the history so the new workout is visible
    );

  return (
    <Screen>
      <Segmented value={QUICK.some((q) => q.value === type) ? type : null} onChange={setType} options={QUICK} />
      <TextField label={tr("forms.addWorkout.workout")} value={type} onChangeText={setType} autoCapitalize="sentences" error={fe.workout_type} />
      <TextField label={tr("forms.addWorkout.duration")} value={duration} onChangeText={setDuration} keyboardType="number-pad" error={fe.duration_min} />
      <Segmented<WorkoutStatus> value={status} onChange={setStatus} options={[{ value: "done", label: tr("screens.workouts.done") }, { value: "skipped", label: tr("screens.workouts.skipped") }]} />
      {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
      <Button title={tr("forms.addWorkout.save")} onPress={submit} loading={create.isPending} disabled={!type.trim()} />
    </Screen>
  );
}
