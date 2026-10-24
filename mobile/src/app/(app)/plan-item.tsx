import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";

import { useCreatePlanItem, useDeletePlanItem, usePlanItems, useUpdatePlanItem } from "@/api/hooks";
import type { PlanKind } from "@/api/types";
import { errorMessage, fieldErrors, numStr, parseNumber } from "@/lib/forms";
import { Button, ErrorText, Screen, Segmented, Text, TextField } from "@/ui";
import { DAY_LABELS } from "./plan";

export default function PlanItemForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const items = usePlanItems();
  const create = useCreatePlanItem();
  const update = useUpdatePlanItem();
  const del = useDeletePlanItem();
  const existing = id ? items.data?.data.find((i) => i.id === id) : undefined;

  const [kind, setKind] = useState<PlanKind>(existing?.kind ?? "meal");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [time, setTime] = useState(existing?.time_of_day ?? "");
  const [days, setDays] = useState<number[]>(existing?.days_of_week ?? [0, 1, 2, 3, 4, 5, 6]);
  const [calories, setCalories] = useState(numStr(existing?.target_calories));
  const [duration, setDuration] = useState(numStr(existing?.target_duration_min));
  const [active, setActive] = useState(existing?.active ?? true);

  const mutation = id ? update : create;
  const fe = fieldErrors(mutation.error);
  const toggle = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()));

  if (id && items.isPending) return <Screen><Text muted>Loading…</Text></Screen>;

  const submit = () => {
    const fields = {
      kind, title: title.trim(), time_of_day: time || null, days_of_week: days,
      target_calories: kind === "meal" ? (parseNumber(calories) ?? null) : null,
      target_duration_min: kind === "workout" ? (parseNumber(duration) ?? null) : null, active,
    };
    const opts = { onSuccess: () => router.back() };
    if (id) update.mutate({ id, ...fields }, opts);
    else create.mutate(fields, opts);
  };

  const confirmDelete = () =>
    Alert.alert("Delete plan item?", "Past logs are kept.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => del.mutate(id!, { onSuccess: () => router.back() }) },
    ]);

  return (
    <Screen>
      <Segmented<PlanKind> value={kind} onChange={setKind} options={[{ value: "meal", label: "Meal" }, { value: "workout", label: "Workout" }]} />
      <TextField label="Title" value={title} onChangeText={setTitle} autoCapitalize="sentences" error={fe.title} />
      <TextField label="Time (HH:MM)" value={time} onChangeText={setTime} placeholder="12:30" keyboardType="numbers-and-punctuation" error={fe.time_of_day} />
      <View style={{ gap: 4 }}>
        <Text variant="caption">Days</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DAY_LABELS.map((label, d) => (
            <Button key={label} title={days.includes(d) ? `✓ ${label}` : label} variant={days.includes(d) ? "primary" : "secondary"} onPress={() => toggle(d)} />
          ))}
        </View>
        {fe.days_of_week ? <ErrorText>{fe.days_of_week}</ErrorText> : null}
      </View>
      {kind === "meal"
        ? <TextField label="Target calories (optional)" value={calories} onChangeText={setCalories} keyboardType="number-pad" error={fe.target_calories} />
        : <TextField label="Target duration, min (optional)" value={duration} onChangeText={setDuration} keyboardType="number-pad" error={fe.target_duration_min} />}
      {id ? <Segmented<string> value={active ? "on" : "off"} onChange={(v) => setActive(v === "on")} options={[{ value: "on", label: "Active" }, { value: "off", label: "Paused" }]} /> : null}
      {mutation.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(mutation.error)}</ErrorText> : null}
      <Button title="Save" onPress={submit} loading={mutation.isPending} disabled={!title.trim() || days.length === 0} />
      {id ? <Button title="Delete" variant="danger" onPress={confirmDelete} /> : null}
    </Screen>
  );
}
