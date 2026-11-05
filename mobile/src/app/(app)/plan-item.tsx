import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useCreatePlanItem, useDeletePlanItem, usePlanItems, useUpdatePlanItem } from "@/api/hooks";
import type { PlanKind } from "@/api/types";
import { errorMessage, fieldErrors, numStr, parseNumber } from "@/lib/forms";
import { Button, ErrorText, Screen, Segmented, Text, TextField } from "@/ui";
import { DayPicker } from "@/ui/DayPicker";

export default function PlanItemForm() {
  const { t: tr } = useTranslation();
  const { id, kind: presetKind, title: presetTitle, time: presetTime, day: presetDay } = useLocalSearchParams<{ id?: string; kind?: string; title?: string; time?: string; day?: string }>(); // the preset params prefill a new item from the Daily plan shortcuts
  const router = useRouter();
  const items = usePlanItems();
  const create = useCreatePlanItem();
  const update = useUpdatePlanItem();
  const del = useDeletePlanItem();
  const existing = id ? items.data?.data.find((i) => i.id === id) : undefined;

  const [kind, setKind] = useState<PlanKind>(existing?.kind ?? (presetKind === "workout" ? "workout" : "meal"));
  const [title, setTitle] = useState(existing?.title ?? presetTitle ?? "");
  const [time, setTime] = useState(existing?.time_of_day ?? presetTime ?? "");
  const [days, setDays] = useState<number[]>(existing?.days_of_week ?? (presetDay != null ? [Number(presetDay)] : [0, 1, 2, 3, 4, 5, 6]));
  const [calories, setCalories] = useState(numStr(existing?.target_calories));
  const [duration, setDuration] = useState(numStr(existing?.target_duration_min));
  const [active, setActive] = useState(existing?.active ?? true);

  const mutation = id ? update : create;
  const fe = fieldErrors(mutation.error);

  if (id && items.isPending) return <Screen><Text muted>{tr("forms.loading")}</Text></Screen>;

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
    Alert.alert(tr("forms.planItem.deleteTitle"), tr("forms.planItem.deleteBody"), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(id!, { onSuccess: () => router.back() }) },
    ]);

  return (
    <Screen>
      <Segmented<PlanKind> value={kind} onChange={setKind} options={[{ value: "meal", label: tr("forms.plan.meal") }, { value: "workout", label: tr("forms.plan.workout") }]} />
      <TextField label={tr("forms.planItem.title")} value={title} onChangeText={setTitle} autoCapitalize="sentences" error={fe.title} />
      <TextField label={tr("forms.planItem.time")} value={time} onChangeText={setTime} placeholder="12:30" keyboardType="numbers-and-punctuation" error={fe.time_of_day} />
      <DayPicker value={days} onChange={setDays} error={fe.days_of_week} />
      {kind === "meal"
        ? <TextField label={tr("forms.planItem.targetCalories")} value={calories} onChangeText={setCalories} keyboardType="number-pad" error={fe.target_calories} />
        : <TextField label={tr("forms.planItem.targetDuration")} value={duration} onChangeText={setDuration} keyboardType="number-pad" error={fe.target_duration_min} />}
      {id ? <Segmented<string> value={active ? "on" : "off"} onChange={(v) => setActive(v === "on")} options={[{ value: "on", label: tr("forms.planItem.active") }, { value: "off", label: tr("forms.planItem.pausedLabel") }]} /> : null}
      {mutation.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(mutation.error)}</ErrorText> : null}
      <Button title={tr("forms.save")} onPress={submit} loading={mutation.isPending} disabled={!title.trim() || days.length === 0} />
      {id ? <Button title={tr("forms.delete")} variant="danger" onPress={confirmDelete} /> : null}
    </Screen>
  );
}
