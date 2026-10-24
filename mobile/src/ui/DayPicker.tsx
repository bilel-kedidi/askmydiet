import { Pressable, Text as RNText, View } from "react-native";

import { Text, spacing, useTheme } from "@/ui";

// Monday first; values follow Ruby's Date#wday (0 = Sunday).
const DAYS = [
  { value: 1, label: "Mon" }, { value: 2, label: "Tue" }, { value: 3, label: "Wed" }, { value: 4, label: "Thu" },
  { value: 5, label: "Fri" }, { value: 6, label: "Sat" }, { value: 0, label: "Sun" },
];
const PRESETS = [
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { label: "Weekends", days: [0, 6] },
];

const same = (a: number[], b: number[]) => a.length === b.length && b.every((d) => a.includes(d));

export function DayPicker({ value, onChange, error }: { value: number[]; onChange: (days: number[]) => void; error?: string }) {
  const t = useTheme();
  const toggle = (d: number) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort());

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="caption">Days</Text>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {PRESETS.map((p) => {
          const active = same(value, p.days);
          return (
            <Pressable key={p.label} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChange(p.days)}
              style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: active ? t.primary : t.border, backgroundColor: t.card }}>
              <RNText style={{ color: active ? t.primary : t.muted, fontWeight: "600", fontSize: 13 }}>{p.label}</RNText>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {DAYS.map((d) => {
          const on = value.includes(d.value);
          return (
            <Pressable key={d.value} accessibilityRole="button" accessibilityLabel={d.label} accessibilityState={{ selected: on }} onPress={() => toggle(d.value)}
              style={{ flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: on ? t.primary : t.border, backgroundColor: on ? t.primary : t.card }}>
              <RNText numberOfLines={1} style={{ color: on ? t.onPrimary : t.text, fontWeight: "600", fontSize: 13 }}>{d.label}</RNText>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text variant="caption" style={{ color: t.danger }}>{error}</Text> : null}
    </View>
  );
}
