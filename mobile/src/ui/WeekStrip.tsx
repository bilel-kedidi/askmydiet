import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, View } from "react-native";

import { useDays } from "@/api/hooks";
import type { DaySummaries } from "@/api/types";
import { addDays, startOfWeek, weekdayShort } from "@/lib/dates";
import { dayFill, daySwatch, dayStatus, type DayStatus } from "@/lib/dayStatus";
import { useIsDark } from "@/stores/appearance";
import { Text, spacing } from "./index";
import { useTheme } from "./theme";

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export type ColoredDay = { date: string; status: DayStatus; fill: number };

/** The days of a summary with their status and fill, keyed by date. */
export function colorDays(data: DaySummaries | undefined): Map<string, ColoredDay> {
  const out = new Map<string, ColoredDay>();
  for (const d of data?.days ?? []) {
    out.set(d.date, {
      date: d.date, fill: dayFill(d.calories, data!.target),
      status: dayStatus({ calories: d.calories, target: data!.target, goal: data!.goal_type, wellbeing: data!.wellbeing_mode, lowIntakeKcal: data!.low_intake_kcal }),
    });
  }
  return out;
}

/** One coloured day: a pill in the week strip, a circle in the month view. Filled from the bottom by the share of the target eaten. */
export function DayCell({ iso, day, today, selected, shape, label, onPress }: {
  iso: string; day?: ColoredDay; today: string; selected: boolean; shape: "pill" | "circle"; label?: string; onPress: () => void;
}) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const dark = useIsDark();
  const future = iso > today;
  const status = future ? "empty" : day?.status ?? "empty";
  const sw = daySwatch(status, dark, iso === today);
  const pill = shape === "pill";
  const size = pill ? { width: 40, height: 70, borderRadius: 20 } : { width: 38, height: 38, borderRadius: 19 };
  const date = toDate(iso);

  return (
    <Pressable accessibilityRole="button" disabled={future} onPress={onPress}
      accessibilityLabel={`${date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}, ${tr(`calendar.status.${status}`)}`}
      accessibilityState={{ selected, disabled: future }}
      style={{ ...size, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 2, opacity: future ? 0.35 : 1,
        backgroundColor: sw?.bg ?? t.card, borderWidth: selected ? 2.5 : 1, borderColor: selected ? t.text : sw ? "transparent" : t.border }}>
      {sw && day ? <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${Math.round(day.fill * 100)}%`, backgroundColor: sw.fill }} /> : null}
      {label ? <Text variant="caption" style={{ color: sw?.text ?? t.muted, fontWeight: "600" }}>{label}</Text> : null}
      <Text style={{ fontWeight: "700", color: sw?.text ?? t.text }}>{date.getDate()}</Text>
    </Pressable>
  );
}

/** One week, Monday first, each day coloured by how it went. Days after `today` can't be picked. */
export function WeekStrip({ selected, today, onSelect }: { selected: string; today: string; onSelect: (iso: string) => void }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const start = startOfWeek(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const colored = colorDays(useDays(start, addDays(start, 6)).data);
  const canGoNext = addDays(start, 7) <= today;
  const shift = (weeks: number) => {
    const target = addDays(selected, weeks * 7);
    onSelect(target > today ? today : target);
  };

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.today.previousWeek")} onPress={() => shift(-1)} hitSlop={8} style={{ width: 22, alignItems: "center" }}>
        <Ionicons name="chevron-back" size={20} color={t.muted} />
      </Pressable>
      <View style={{ flex: 1, flexDirection: "row", justifyContent: "space-between" }}>
        {days.map((iso) => (
          <DayCell key={iso} iso={iso} day={colored.get(iso)} today={today} selected={iso === selected} shape="pill"
            label={weekdayShort(toDate(iso).getDay()).charAt(0).toUpperCase()} onPress={() => onSelect(iso)} />
        ))}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.today.nextWeek")} onPress={() => shift(1)} disabled={!canGoNext} hitSlop={8} style={{ width: 22, alignItems: "center", opacity: canGoNext ? 1 : 0.3 }}>
        <Ionicons name="chevron-forward" size={20} color={t.muted} />
      </Pressable>
    </View>
  );
}

const LEGEND: DayStatus[] = ["ok", "over", "high", "low", "empty"];

/** A calendar button that opens a month view with every day coloured, to jump to any past day. */
export function CalendarButton({ value, today, onChange }: { value: string; today: string; onChange: (iso: string) => void }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const dark = useIsDark();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.slice(0, 7));
  const first = `${month}-01`;
  const last = addDays(addDays(first.slice(0, 8) + "28", 4).slice(0, 8) + "01", -1); // last day of the month
  const colored = colorDays(useDays(first, last, open).data);
  const lead = (toDate(first).getDay() + 6) % 7; // blank cells before the 1st, Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: toDate(last).getDate() }, (_, i) => addDays(first, i))];
  const shiftMonth = (n: number) => setMonth(addDays(`${month}-15`, n * 30).slice(0, 7));
  const canGoNext = month < today.slice(0, 7);
  const monthName = toDate(first).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const title = monthName.charAt(0).toUpperCase() + monthName.slice(1); // "Noviembre de 2026": only the first letter

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.today.pickDate")} onPress={() => { setMonth(value.slice(0, 7)); setOpen(true); }} hitSlop={10}>
        <Ionicons name="calendar-outline" size={26} color={t.text} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: spacing.lg }}>
          <Pressable onPress={() => {}} style={{ backgroundColor: t.card, borderRadius: 24, padding: spacing.lg, gap: spacing.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Pressable accessibilityRole="button" accessibilityLabel={tr("calendar.previousMonth")} onPress={() => shiftMonth(-1)} hitSlop={10}><Ionicons name="chevron-back" size={22} color={t.text} /></Pressable>
              <Text variant="heading">{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={tr("calendar.nextMonth")} onPress={() => shiftMonth(1)} disabled={!canGoNext} hitSlop={10} style={{ opacity: canGoNext ? 1 : 0.3 }}><Ionicons name="chevron-forward" size={22} color={t.text} /></Pressable>
            </View>
            <View style={{ flexDirection: "row" }}>
              {[1, 2, 3, 4, 5, 6, 0].map((w) => <Text key={w} variant="caption" style={{ width: `${100 / 7}%`, textAlign: "center" }}>{weekdayShort(w).charAt(0).toUpperCase()}</Text>)}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 6 }}>
              {cells.map((iso, i) => (
                <View key={iso ?? `blank-${i}`} style={{ width: `${100 / 7}%`, alignItems: "center" }}>
                  {iso ? <DayCell iso={iso} day={colored.get(iso)} today={today} selected={iso === value} shape="circle" onPress={() => { onChange(iso); setOpen(false); }} /> : null}
                </View>
              ))}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
              {LEGEND.map((s) => {
                const sw = daySwatch(s, dark);
                return (
                  <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: sw?.fill ?? t.card, borderWidth: sw ? 0 : 1, borderColor: t.border }} />
                    <Text variant="caption">{tr(`calendar.status.${s}`)}</Text>
                  </View>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
