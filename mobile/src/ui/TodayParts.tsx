import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import type { Dashboard, Subscription, UnitSystem } from "@/api/types";
import { formatDay, toISODate } from "@/lib/dates";
import { formatVolume } from "@/lib/units";
import { Card, ProgressBar, Row, Text, spacing } from "./index";
import { FastingStrip } from "./FastingCard";
import { Ring } from "./Ring";
import { useTheme } from "./theme";

/** The header's streak: a small flame with the number of days in a row with something logged. */
export function StreakChip({ days }: { days: number }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${days} ${tr("screens.today.dayStreak", { count: days })}`}
      style={{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: days > 0 ? "#FAEEDA" : t.card, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Ionicons name="flame" size={16} color={days > 0 ? "#BA7517" : t.muted} />
      <Text style={{ fontWeight: "700", color: days > 0 ? "#633806" : t.muted }}>{days}</Text>
    </View>
  );
}

function MacroBar({ label, grams, goal, color }: { label: string; grams: number; goal: number | undefined; color: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      {/* Long names ("Carbohidratos 106/176 g") shrink to fit their third instead of losing the numbers. */}
      <Text variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label} {Math.round(grams)}{goal ? `/${goal}` : ""} g</Text>
      <ProgressBar value={grams} max={goal ?? Math.max(grams, 1)} color={color} />
    </View>
  );
}

/** The main card: calories left, eaten, target and burned, the three macros, and fasting. The same in wellbeing mode. */
export function CalorieHero({ d, isToday, onOpen }: { d: Dashboard; isToday: boolean; onOpen: () => void }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const { consumed, target, burned } = d.calories;

  const over = !!target && consumed > target;
  const rows: [string, number][] = [[tr("screens.today.eaten"), consumed]];
  if (target) rows.push([tr("screens.today.target"), target]);
  if (burned) rows.push([tr("screens.today.burned"), burned]);

  return (
    <Pressable accessibilityRole="button" accessibilityHint={tr("nutrition.hint")} onPress={onOpen}>
      <Card>
        <Row style={{ gap: spacing.md }}>
          <Ring size={124} stroke={13} progress={target ? consumed / target : 0} over={over}>
            <Text style={{ fontSize: 26, fontWeight: "800" }}>{target ? Math.abs(target - consumed).toLocaleString() : consumed.toLocaleString()}</Text>
            <Text variant="caption">{!target ? tr("screens.kcal") : over ? tr("screens.today.kcalOver") : tr("screens.today.kcalLeft")}</Text>
          </Ring>
          <View style={{ flex: 1, gap: spacing.sm }}>
            {rows.map(([label, value]) => (
              <Row key={label}><Text muted>{label}</Text><Text style={{ fontWeight: "700" }}>{value.toLocaleString()}</Text></Row>
            ))}
          </View>
        </Row>
        <Row style={{ gap: spacing.md, alignItems: "flex-start" }}>
          <MacroBar label={tr("screens.today.protein")} grams={d.macros.protein_g} goal={d.macros.targets?.protein_g} color={t.protein} />
          <MacroBar label={tr("screens.today.carbs")} grams={d.macros.carbs_g} goal={d.macros.targets?.carbs_g} color={t.carbs} />
          <MacroBar label={tr("screens.today.fat")} grams={d.macros.fat_g} goal={d.macros.targets?.fat_g} color={t.fat} />
        </Row>
        {isToday ? <FastingStrip /> : null}
      </Card>
    </Pressable>
  );
}

function Action({ icon, label, onPress, primary, disabled }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ alignItems: "center", gap: 4, flex: 1, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: primary ? t.primary : t.card, borderWidth: primary ? 0 : 1, borderColor: t.border }}>
        <Ionicons name={icon} size={24} color={primary ? t.onPrimary : t.text} />
      </View>
      <Text variant="caption" numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/**
 * The four most frequent tasks under the calories, always in the same places. The first is "Snap meal" while a photo
 * estimate is left today, otherwise it scans a barcode. Wellbeing mode never limits logging meals.
 */
export function QuickActions({ d, subscription, date, isToday, waterLabel, onWater, waterBusy }: {
  d: Dashboard; subscription: Subscription | undefined; date: string; isToday: boolean; waterLabel: string; onWater: () => void; waterBusy: boolean;
}) {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const dayParams = isToday ? {} : { date };
  const estimatesLeft = subscription ? subscription.usage.estimates_today < subscription.limits.estimates_per_day : true;
  const canSnap = estimatesLeft;

  return (
    <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
      {canSnap
        ? <Action primary icon="camera" label={tr("screens.today.snapMeal")} onPress={() => router.push({ pathname: "/add-meal", params: { ...dayParams, photo: "1" } })} />
        : <Action primary icon="barcode-outline" label={tr("screens.today.scanBarcode")} onPress={() => router.push({ pathname: "/add-meal", params: { ...dayParams, scan: "1" } })} />}
      <Action icon="search" label={tr("screens.today.searchFood")} onPress={() => router.push({ pathname: "/add-meal", params: dayParams })} />
      <Action icon="water" label={waterLabel} onPress={onWater} disabled={waterBusy} />
      <Action icon="barbell" label={tr("screens.today.workout")} onPress={() => router.push({ pathname: "/add-workout", params: { ...dayParams, next: "workouts" } })} />
    </View>
  );
}

function Tile({ icon, label, value, sub, progress, color, onPress, footer }: {
  icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; value: string; sub?: string; progress?: [number, number]; color?: string; onPress?: () => void; footer?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} onPress={onPress} disabled={!onPress} style={{ flex: 1 }}>
      <Card style={{ flex: 1, padding: spacing.md, gap: 4 }}>
        <Row style={{ justifyContent: "flex-start", gap: 4 }}>
          <Ionicons name={icon} size={14} color={color ?? t.muted} />
          <Text variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
        </Row>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 18, fontWeight: "800" }}>{value}</Text>
        {progress ? <ProgressBar value={progress[0]} max={progress[1]} color={color} /> : null}
        {sub ? <Text variant="caption" numberOfLines={1}>{sub}</Text> : null}
        {footer}
      </Card>
    </Pressable>
  );
}

/** Water, steps and workouts side by side. */
export function DayTiles({ d, units, date, isToday, onUndoWater, undoLabel }: { d: Dashboard; units: UnitSystem; date: string; isToday: boolean; onUndoWater?: () => void; undoLabel?: string }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const router = useRouter();
  const water = d.water;
  return (
    <Row style={{ alignItems: "stretch", gap: spacing.sm }}>
      <Tile icon="water" color={t.blue} label={tr("screens.today.water")} value={formatVolume(water.consumed_ml, units)}
        progress={water.target_ml ? [water.consumed_ml, water.target_ml] : undefined}
        sub={water.target_ml ? tr("screens.today.ofAmount", { amount: formatVolume(water.target_ml, units) }) : undefined}
        footer={onUndoWater && undoLabel ? (
          <Pressable accessibilityRole="button" accessibilityLabel={undoLabel} onPress={onUndoWater} hitSlop={8}>
            <Text variant="caption" style={{ color: t.accentText, fontWeight: "600" }}>{tr("screens.today.undo")}</Text>
          </Pressable>
        ) : null} />
      <Tile icon="walk" color={t.steps} label={tr("screens.today.steps")} onPress={() => router.push("/steps")}
        value={d.activity ? d.activity.steps.toLocaleString() : "—"}
        progress={d.activity?.step_target ? [d.activity.steps, d.activity.step_target] : undefined}
        sub={!d.activity ? tr("screens.today.connectSteps") : d.activity.step_target ? tr("screens.today.ofAmount", { amount: d.activity.step_target.toLocaleString() }) : undefined} />
      <Tile icon="barbell" color={t.primary} label={tr("screens.today.workouts")} onPress={() => router.push("/workouts")}
        value={tr("screens.today.workoutsToday", { n: d.workouts_done })}
        progress={[d.workouts_done, Math.max(d.workouts_planned ?? 0, 1)]}
        sub={d.workouts_planned ? tr("screens.today.ofAmount", { amount: d.workouts_planned }) : isToday ? tr("common.today") : formatDay(date, toISODate())} />
    </Row>
  );
}
