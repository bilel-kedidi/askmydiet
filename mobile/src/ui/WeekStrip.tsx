import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { t as tr } from "@/i18n";
import { addDays, startOfWeek, weekdayShort } from "@/lib/dates";
import { GradientFill, Text, spacing, useTheme } from "@/ui";

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** One week, Monday first: pick a day to see its numbers. Days after `today` can't be picked; a dot marks days with meals logged. */
export function WeekStrip({ selected, today, onSelect, loggedDays }: { selected: string; today: string; onSelect: (iso: string) => void; loggedDays?: ReadonlySet<string> }) {
  const t = useTheme();
  const start = startOfWeek(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const canGoNext = addDays(start, 7) <= today;

  // Moving week keeps the same weekday, or the last allowed day.
  const shift = (weeks: number) => {
    const target = addDays(selected, weeks * 7);
    onSelect(target > today ? today : target);
  };

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.today.previousWeek")} onPress={() => shift(-1)} hitSlop={8} style={{ width: 24, alignItems: "center" }}>
        <Ionicons name="chevron-back" size={20} color={t.muted} />
      </Pressable>
      <View style={{ flex: 1, flexDirection: "row", justifyContent: "space-between" }}>
        {days.map((iso) => {
          const date = toDate(iso);
          const isSelected = iso === selected;
          const future = iso > today;
          const letter = weekdayShort(date.getDay()).charAt(0).toUpperCase();
          return (
            <Pressable
              key={iso}
              accessibilityRole="button"
              accessibilityLabel={date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
              accessibilityState={{ selected: isSelected, disabled: future }}
              disabled={future}
              onPress={() => onSelect(iso)}
              style={{ width: 40, height: 66, borderRadius: 20, alignItems: "center", justifyContent: "center", gap: 2, overflow: "hidden", opacity: future ? 0.35 : 1 }}
            >
              {isSelected ? <GradientFill /> : null}
              <Text variant="caption" style={{ color: isSelected ? "#FFFFFF" : t.muted, fontWeight: "600" }}>{letter}</Text>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: iso === today && !isSelected ? 1.5 : 0, borderColor: t.selectedBorder, backgroundColor: isSelected ? "rgba(255,255,255,0.28)" : "transparent" }}>
                <Text style={{ fontWeight: "700", color: isSelected ? "#FFFFFF" : t.text }}>{date.getDate()}</Text>
              </View>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: loggedDays?.has(iso) ? (isSelected ? "#FFFFFF" : t.selectedBorder) : "transparent" }} />
            </Pressable>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.today.nextWeek")} onPress={() => shift(1)} disabled={!canGoNext} hitSlop={8} style={{ width: 24, alignItems: "center", opacity: canGoNext ? 1 : 0.3 }}>
        <Ionicons name="chevron-forward" size={20} color={t.muted} />
      </Pressable>
    </View>
  );
}

/** A calendar button that jumps to any past day (the system date picker). */
export function CalendarButton({ value, max, onChange }: { value: string; max: string; onChange: (iso: string) => void }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const picker = (
    <DateTimePicker
      value={toDate(value)}
      mode="date"
      display={Platform.OS === "ios" ? "compact" : "default"}
      maximumDate={toDate(max)}
      onChange={(_, d) => {
        setOpen(false);
        if (d) onChange(toISO(d));
      }}
    />
  );
  if (Platform.OS === "ios") return picker;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.today.pickDate")} onPress={() => setOpen(true)} hitSlop={10}>
        <Ionicons name="calendar-outline" size={26} color={t.text} />
      </Pressable>
      {open ? picker : null}
    </>
  );
}
