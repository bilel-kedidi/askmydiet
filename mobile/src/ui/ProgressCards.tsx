import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import type { Dashboard, UnitSystem } from "@/api/types";
import { addDays, startOfWeek, weekdayShort } from "@/lib/dates";
import { formatWeight } from "@/lib/units";
import { ProgressBar, Text, spacing } from "./index";
import { useTheme } from "./theme";

const card = { flex: 1, borderRadius: 20, overflow: "hidden" as const };

/** Latest weight, the bar towards the goal and a shortcut to log a new weigh-in. */
export function WeightProgressCard({ weight, units }: { weight: Dashboard["weight"]; units: UnitSystem }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const router = useRouter();
  const current = weight.latest_kg ?? weight.start_kg;
  const goal = weight.goal_type === "maintain"
    ? tr("screens.today.maintainAround", { weight: formatWeight(weight.start_kg, units) })
    : weight.target_kg != null ? tr("screens.today.goalWeight", { weight: formatWeight(weight.target_kg, units) }) : null;

  return (
    <View style={[card, { backgroundColor: t.card, borderWidth: 1, borderColor: t.border }]}>
      <Pressable accessibilityRole="button" accessibilityHint={tr("screens.today.openWeight")} onPress={() => router.push("/weight")}
        style={{ flex: 1, padding: spacing.md, alignItems: "center", justifyContent: "center", gap: 6 }}>
        <Text muted>{tr("screens.today.yourWeight")}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 30, fontWeight: "800" }}>{formatWeight(current, units)}</Text>
        {weight.progress_pct != null ? <View style={{ alignSelf: "stretch" }}><ProgressBar value={weight.progress_pct} max={100} /></View> : null}
        {goal ? <Text muted numberOfLines={2} style={{ textAlign: "center" }}>{goal}</Text> : null}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push("/add-weight")}
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: t.text, paddingHorizontal: spacing.md, paddingVertical: 12 }}>
        <Text style={{ color: t.bg, fontWeight: "700" }}>{tr("screens.weight.logWeight")}</Text>
        <Ionicons name="arrow-forward" size={18} color={t.bg} />
      </Pressable>
    </View>
  );
}

/** The logging streak as a flame, with this week's days ticked when something was logged. */
export function StreakCard({ streak, best, date, today, loggedDays }: { streak: number; best: number; date: string; today: string; loggedDays: Set<string> }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const monday = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const flame = streak > 0 ? t.warn : t.track;
  const label = days.map((d) => `${weekdayShort(new Date(`${d}T12:00:00`).getDay())} ${loggedDays.has(d) ? "✓" : "–"}`).join(", ");

  return (
    <View accessible accessibilityLabel={`${tr("screens.today.dayStreak", { count: streak })}: ${streak}. ${label}`}
      style={[card, { backgroundColor: t.card, borderWidth: 1, borderColor: t.border, padding: spacing.md, alignItems: "center", gap: 6 }]}>
      <Ionicons name="flame" size={44} color={flame} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: streak > 0 ? t.warn : t.muted, fontSize: 32, lineHeight: 36, fontWeight: "800" }}>{streak}</Text>
      <Text style={{ color: streak > 0 ? t.warn : t.muted, fontWeight: "700", fontSize: 15, marginTop: -4 }}>{tr("screens.today.dayStreak", { count: streak })}</Text>
      {best > streak ? <Text variant="caption">{tr("screens.today.bestStreak", { days: tr("screens.today.streakDays", { count: best }) })}</Text> : null}
      <View style={{ flexDirection: "row", alignSelf: "stretch", justifyContent: "space-between" }}>
        {days.map((d) => {
          const done = loggedDays.has(d);
          const ahead = d > today;
          return (
            <View key={d} style={{ alignItems: "center", gap: 3 }}>
              <Text variant="caption" style={{ fontSize: 11 }}>{weekdayShort(new Date(`${d}T12:00:00`).getDay()).slice(0, 1).toUpperCase()}</Text>
              <View style={{ width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: done ? t.warn : t.track,
                opacity: ahead ? 0.45 : 1, borderWidth: d === today ? 2 : 0, borderColor: t.text }}>
                {done ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
