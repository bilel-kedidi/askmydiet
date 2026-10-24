import DateTimePicker from "@react-native-community/datetimepicker";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, View } from "react-native";

import { Card, Text, spacing, useTheme } from "@/ui";

export function StepHeader({ step, total, title, subtitle }: { step: number; total: number; title: string; subtitle?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Step ${step} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? t.primary : t.track }} />
        ))}
      </View>
      <Text variant="caption">Step {step} of {total}</Text>
      <Text variant="title">{title}</Text>
      {subtitle ? <Text muted>{subtitle}</Text> : null}
    </View>
  );
}

export function OptionCard({ title, description, selected, onPress, badge, warning, children }: {
  title: string; description?: string; selected: boolean; onPress: () => void; badge?: string; warning?: string | null; children?: ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title} onPress={onPress}>
      <Card style={{ borderColor: selected ? t.primary : t.border, borderWidth: selected ? 2 : 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>{title}</Text>
          {badge ? (
            <View style={{ backgroundColor: t.primary, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Text variant="caption" style={{ color: t.onPrimary, fontWeight: "600" }}>{badge}</Text>
            </View>
          ) : null}
        </View>
        {description ? <Text muted>{description}</Text> : null}
        {children}
        {warning ? <Text variant="caption" style={{ color: t.warn }}>{warning}</Text> : null}
      </Card>
    </Pressable>
  );
}

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function DateField({ label, value, onChange, error, maximumDate = new Date() }: {
  label: string; value: string; onChange: (iso: string) => void; error?: string; maximumDate?: Date;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const date = toDate(value);
  const picker = (
    <DateTimePicker
      value={date}
      mode="date"
      display={Platform.OS === "ios" ? "compact" : "default"}
      maximumDate={maximumDate}
      onChange={(_, d) => {
        setOpen(false);
        if (d) onChange(toISO(d));
      }}
    />
  );
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="caption">{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: t.card, borderColor: error ? t.danger : t.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, minHeight: 50 }}>
        {Platform.OS === "ios" ? picker : (
          <>
            <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label}>
              <Text>{date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</Text>
            </Pressable>
            {open ? picker : null}
          </>
        )}
      </View>
      {error ? <Text variant="caption" style={{ color: t.danger }}>{error}</Text> : null}
    </View>
  );
}
