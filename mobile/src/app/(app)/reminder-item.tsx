import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";

import { useCreateReminder, useDeleteReminder, useReminders, useUpdateReminder } from "@/api/hooks";
import type { ReminderKind } from "@/api/types";
import { errorMessage, fieldErrors } from "@/lib/forms";
import { Button, ErrorText, Screen, Segmented, Text, TextField } from "@/ui";

import { DAY_LABELS } from "./plan";
import { KIND_LABELS } from "./reminders";

export default function ReminderItem() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const reminders = useReminders();
  const create = useCreateReminder();
  const update = useUpdateReminder();
  const del = useDeleteReminder();
  const existing = id ? reminders.data?.data.find((r) => r.id === id) : undefined;

  const [kind, setKind] = useState<ReminderKind>(existing?.kind ?? "meal");
  const [time, setTime] = useState(existing?.local_time ?? "12:30");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [days, setDays] = useState<number[]>(existing?.days_of_week ?? [0, 1, 2, 3, 4, 5, 6]);

  const mutation = id ? update : create;
  const fe = fieldErrors(mutation.error);
  const toggle = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()));

  if (id && reminders.isPending) return <Screen><Text muted>Loading…</Text></Screen>;

  const submit = () => {
    const fields = { kind, local_time: time, title: title.trim() || null, days_of_week: days };
    const opts = { onSuccess: () => router.back() };
    if (id) update.mutate({ id, ...fields }, opts);
    else create.mutate(fields, opts);
  };

  const confirmDelete = () =>
    Alert.alert("Delete reminder?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => del.mutate(id!, { onSuccess: () => router.back() }) },
    ]);

  return (
    <Screen>
      <Segmented<ReminderKind> value={kind} onChange={setKind} options={(Object.keys(KIND_LABELS) as ReminderKind[]).map((k) => ({ value: k, label: KIND_LABELS[k] }))} />
      <TextField label="Time (HH:MM)" value={time} onChangeText={setTime} placeholder="12:30" keyboardType="numbers-and-punctuation" error={fe.local_time} />
      <TextField label="Message (optional)" value={title} onChangeText={setTitle} autoCapitalize="sentences" />
      <View style={{ gap: 4 }}>
        <Text variant="caption">Days</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DAY_LABELS.map((label, d) => (
            <Button key={label} title={days.includes(d) ? `✓ ${label}` : label} variant={days.includes(d) ? "primary" : "secondary"} onPress={() => toggle(d)} />
          ))}
        </View>
      </View>
      {mutation.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(mutation.error)}</ErrorText> : null}
      <Button title="Save" onPress={submit} loading={mutation.isPending} disabled={!/^\d{1,2}:\d{2}$/.test(time) || days.length === 0} />
      {id ? <Button title="Delete" variant="danger" onPress={confirmDelete} /> : null}
    </Screen>
  );
}
