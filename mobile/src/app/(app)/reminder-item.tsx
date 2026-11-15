import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useCreateReminder, useDeleteReminder, useReminders, useUpdateReminder } from "@/api/hooks";
import type { MealType, ReminderKind } from "@/api/types";
import { errorMessage, fieldErrors } from "@/lib/forms";
import { Button, ErrorText, Screen, Segmented, Text, TextField } from "@/ui";
import { DayPicker } from "@/ui/DayPicker";


export default function ReminderItem() {
  const { t: tr } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const reminders = useReminders();
  const create = useCreateReminder();
  const update = useUpdateReminder();
  const del = useDeleteReminder();
  const existing = id ? reminders.data?.data.find((r) => r.id === id) : undefined;

  const [kind, setKind] = useState<ReminderKind>(existing?.kind ?? "meal");
  const [mealType, setMealType] = useState<MealType | null>(existing?.meal_type ?? null);
  const [time, setTime] = useState(existing?.local_time ?? "12:30");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [days, setDays] = useState<number[]>(existing?.days_of_week ?? [0, 1, 2, 3, 4, 5, 6]);

  const mutation = id ? update : create;
  const fe = fieldErrors(mutation.error);

  if (id && reminders.isPending) return <Screen><Text muted>{tr("forms.loading")}</Text></Screen>;

  const submit = () => {
    const fields = { kind, meal_type: kind === "meal" ? mealType : null, local_time: time, title: title.trim() || null, days_of_week: days };
    const opts = { onSuccess: () => router.back() };
    if (id) update.mutate({ id, ...fields }, opts);
    else create.mutate(fields, opts);
  };

  const confirmDelete = () =>
    Alert.alert(tr("forms.reminders.deleteTitle"), undefined, [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(id!, { onSuccess: () => router.back() }) },
    ]);

  return (
    <Screen>
      <Segmented<ReminderKind> value={kind} onChange={setKind} options={(["meal", "workout", "weigh_in", "water"] as ReminderKind[]).map((k) => ({ value: k, label: tr(`forms.reminders.${k}`) }))} />
      {kind === "meal" ? (
        <Segmented<MealType | "any"> value={mealType ?? "any"} onChange={(v) => setMealType(v === "any" ? null : v)}
          options={[{ value: "any", label: tr("forms.reminders.anyMeal") }, ...(["breakfast", "lunch", "dinner", "snack"] as MealType[]).map((m) => ({ value: m, label: tr(`screens.mealType.${m}`) }))]} />
      ) : null}
      <TextField label={tr("forms.planItem.time")} value={time} onChangeText={setTime} placeholder="12:30" keyboardType="numbers-and-punctuation" error={fe.local_time} />
      <TextField label={tr("forms.reminders.message")} value={title} onChangeText={setTitle} autoCapitalize="sentences" />
      <DayPicker value={days} onChange={setDays} error={fe.days_of_week} />
      {mutation.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(mutation.error)}</ErrorText> : null}
      <Button title={tr("forms.save")} onPress={submit} loading={mutation.isPending} disabled={!/^\d{1,2}:\d{2}$/.test(time) || days.length === 0} />
      {id ? <Button title={tr("forms.delete")} variant="danger" onPress={confirmDelete} /> : null}
    </Screen>
  );
}
