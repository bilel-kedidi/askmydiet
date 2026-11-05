import { Pressable, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";

import { parseNumber } from "@/lib/forms";
import { Card, ProgressBar, Text, spacing, useTheme } from "@/ui";

type Props = {
  value: string;
  onChange: (v: string) => void;
  unit: string;
  step: number;
  /** Where the stepper starts when the field is empty. */
  start: number;
  /** "Last: 70.8 kg · Yesterday" */
  lastLine?: string | null;
  /** "−0.5 kg": the change against the last figure, with `good` saying whether it moves toward the goal. */
  deltaText?: string | null;
  good?: boolean | null;
  progressPct?: number | null;
  goalLine?: string | null;
  note?: string;
};

/** The big number, − / + steppers and a "versus last time" card shared by the weight and waist screens. */
export function MeasureEntry({ value, onChange, unit, step, start, lastLine, deltaText, good, progressPct, goalLine, note }: Props) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const today = new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const bump = (dir: 1 | -1) => {
    const n = parseNumber(value);
    const base = n === undefined || Number.isNaN(n) ? start : n;
    onChange(String(Math.max(0, Math.round((base + dir * step) * 10) / 10)));
  };
  const round = (label: string, dir: 1 | -1, glyph: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => bump(dir)}
      style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}
    >
      <Text variant="heading">{glyph}</Text>
    </Pressable>
  );

  return (
    <>
      <View style={{ alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: t.selectedBorder, backgroundColor: t.tint }}>
        <Text variant="caption">{tr("common.today")}, {today}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.lg, paddingVertical: spacing.lg }}>
        {round(tr("forms.measure.less"), -1, "−")}
        <View style={{ alignItems: "center", minWidth: 120 }}>
          <TextInput
            accessibilityLabel={unit}
            value={value}
            onChangeText={onChange}
            keyboardType="decimal-pad"
            placeholder="0.0"
            placeholderTextColor={t.muted}
            style={{ color: t.text, fontSize: 48, fontWeight: "600", textAlign: "center", padding: 0 }}
          />
          <Text muted>{unit}</Text>
        </View>
        {round(tr("forms.measure.more"), 1, "+")}
      </View>
      {lastLine || note ? (
        <Card>
          {lastLine ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
              <Text variant="caption" style={{ flex: 1 }}>{lastLine}</Text>
              {deltaText ? <Text variant="caption" style={{ color: good === null || good === undefined ? t.muted : good ? t.primary : t.danger }}>{deltaText}</Text> : null}
            </View>
          ) : null}
          {progressPct != null ? <ProgressBar value={progressPct} max={100} /> : null}
          {goalLine ? <Text variant="caption">{goalLine}</Text> : null}
          {note ? <Text variant="caption">{note}</Text> : null}
        </Card>
      ) : null}
    </>
  );
}
