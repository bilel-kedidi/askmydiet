import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import type { UnitSystem, WeighIn } from "@/api/types";
import i18n from "@/i18n";
import { formatDay } from "@/lib/dates";
import { formatWeight, kgToLb, weightDelta, weightNumber } from "@/lib/units";
import { changeTone, dayNumber, deltas, MAINTAIN_BAND_KG, RANGES, type WeightRange, type WeightTrend } from "@/lib/weightTrend";
import { useIsDark } from "@/stores/appearance";

import { ProgressBar, Text } from "./index";
import { spacing, useTheme } from "./theme";

const shortDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(i18n.language, opts);
};

/** Colors for a change pill: green toward the goal, amber away from it (never red: a bad week is not a failure). */
function useTone() {
  const t = useTheme();
  const dark = useIsDark();
  return {
    toward: { bg: t.tint, fg: t.accentText },
    away: { bg: dark ? "#3A2A10" : "#FDF0DC", fg: dark ? "#FBBF24" : "#92400E" },
    neutral: { bg: t.track, fg: t.muted },
  };
}

function Pill({ text, tone, icon }: { text: string; tone: "toward" | "away" | "neutral"; icon?: React.ComponentProps<typeof Ionicons>["name"] }) {
  const c = useTone()[tone];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      {icon ? <Ionicons name={icon} size={14} color={c.fg} /> : null}
      <Text style={{ color: c.fg, fontSize: 13, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 4, alignItems: "center" }}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 16, fontWeight: "700" }}>{value}</Text>
      <Text variant="caption" numberOfLines={1} style={{ fontSize: 12 }}>{label}</Text>
    </View>
  );
}

/** Latest weight, change since the start, progress to the goal and the current pace. */
export function WeightSummary({ trend, target, units, today }: { trend: WeightTrend; target: number | null; units: UnitSystem; today: string }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const unit = units === "imperial" ? "lb" : "kg";
  const { latest, change, direction, pace, progressPct, toGo, eta, inBand, start } = trend;
  const tone = changeTone(change, direction);
  const maintain = direction === 0;

  return (
    <View style={{ backgroundColor: t.card, borderRadius: 24, borderWidth: 1, borderColor: t.border, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.sm }}>
        <View style={{ flexShrink: 1 }}>
          <Text variant="caption">{formatDay(latest.measured_on, today)}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 36, fontWeight: "800" }}>
            {weightNumber(latest.weight_kg, units)} <Text muted style={{ fontSize: 17, fontWeight: "600" }}>{unit}</Text>
          </Text>
        </View>
        <Pill tone={maintain ? (inBand ? "toward" : "away") : tone} icon={change < 0 ? "trending-down" : change > 0 ? "trending-up" : "remove"}
          text={tr("screens.weight.sinceStart", { change: `${weightDelta(change, units)} ${unit}` })} />
      </View>

      {progressPct != null && target != null ? (
        <View style={{ gap: 4 }}>
          <ProgressBar value={progressPct} max={100} />
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="caption" style={{ fontSize: 12 }}>{tr("screens.weight.start", { weight: formatWeight(start, units) })}</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: t.accentText }}>{tr("screens.weight.progress", { pct: progressPct })}</Text>
            <Text variant="caption" style={{ fontSize: 12 }}>{tr("screens.weight.goal", { weight: formatWeight(target, units) })}</Text>
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 6 }}>
        <Stat value={pace != null ? `${weightDelta(pace, units)} ${unit}` : "—"} label={tr("screens.weight.perWeek")} />
        {maintain ? (
          <Stat value={`${weightNumber(start - MAINTAIN_BAND_KG, units)}–${weightNumber(start + MAINTAIN_BAND_KG, units)} ${unit}`} label={tr("screens.weight.yourRange")} />
        ) : toGo === 0 ? (
          <Stat value={tr("screens.weight.goalReached")} label={tr("screens.weight.wellDone")} />
        ) : toGo != null ? (
          <Stat value={formatWeight(toGo, units)} label={tr("screens.weight.toGo")} />
        ) : null}
        {eta ? <Stat value={shortDate(eta, { month: "short", year: "numeric" })} label={tr("screens.weight.atThisPace")} /> : null}
      </View>
    </View>
  );
}

export function RangeChips({ value, onChange }: { value: WeightRange; onChange: (r: WeightRange) => void }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityRole="tablist">
      {RANGES.map((r) => {
        const on = r === value;
        return (
          <Pressable key={r} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(r)}
            style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: on ? t.text : t.bg }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: on ? t.card : t.muted }}>{tr(`screens.weight.range.${r}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Weight over time: line with a soft fill, the latest value called out, and the goal (or the maintain band) labelled on the chart. */
export function WeightChart({ list, units, target, band }: { list: WeighIn[]; units: UnitSystem; target: number | null; band: { lo: number; hi: number } | null }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  if (list.length === 0) return null;

  const show = (kg: number) => (units === "imperial" ? kgToLb(kg) : kg);
  const points = [...list].reverse().map((w) => ({ x: dayNumber(w.measured_on), y: show(w.weight_kg), iso: w.measured_on }));
  const goal = target != null ? show(target) : null;
  const zone = band ? { lo: show(band.lo), hi: show(band.hi) } : null;

  const width = 320;
  const height = 184;
  const pad = { l: 30, r: 12, t: 14, b: 24 };
  const ys = [...points.map((p) => p.y), ...(goal != null ? [goal] : []), ...(zone ? [zone.lo, zone.hi] : [])];
  const lo = Math.floor(Math.min(...ys) - 0.5);
  const hi = Math.ceil(Math.max(...ys) + 0.5);
  const x0 = points[0].x;
  const xSpan = Math.max(points[points.length - 1].x - x0, 1);
  const px = (x: number) => (points.length === 1 ? (pad.l + width - pad.r) / 2 : pad.l + ((x - x0) / xSpan) * (width - pad.l - pad.r));
  const py = (y: number) => pad.t + (1 - (y - lo) / (hi - lo)) * (height - pad.t - pad.b);
  const bottom = height - pad.b;

  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join(" ");
  const area = points.length > 1 ? `${line} L${px(points[points.length - 1].x).toFixed(1)} ${bottom} L${px(x0).toFixed(1)} ${bottom} Z` : null;
  const last = points[points.length - 1];
  const lx = px(last.x);
  const ly = py(last.y);

  // The latest value sits on the side of the point away from the goal line, inside the chart.
  const valueText = weightNumber(list[0].weight_kg, units);
  const vw = valueText.length * 7 + 16;
  const goalBelow = goal == null || py(goal) > ly;
  const vy = goalBelow ? (ly - 32 < pad.t ? ly + 12 : ly - 32) : (ly + 32 > bottom ? ly - 32 : ly + 12);
  const vx = Math.min(Math.max(lx - vw / 2, pad.l), width - pad.r - vw);

  const goalText = goal != null ? tr("screens.weight.goal", { weight: weightNumber(target!, units) }) : null;
  const gw = goalText ? goalText.length * 6.4 + 16 : 0;
  const gy = goal != null ? (py(goal) - 22 < pad.t ? py(goal) + 4 : py(goal) - 22) : 0;
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  const xLabels = points.length > 2 ? [points[0], points[Math.floor((points.length - 1) / 2)], last] : points.length === 2 ? [points[0], last] : [last];

  return (
    <View accessible accessibilityLabel={tr("common.weightChart")}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {ticks.map((v) => (
          <Line key={`g${v}`} x1={pad.l} x2={width - pad.r} y1={py(v)} y2={py(v)} stroke={t.border} strokeWidth={1} />
        ))}
        {ticks.map((v) => (
          <SvgText key={`t${v}`} x={0} y={py(v) + 4} fontSize={11} fill={t.muted}>{v}</SvgText>
        ))}
        {zone ? <Rect x={pad.l} width={width - pad.l - pad.r} y={py(zone.hi)} height={py(zone.lo) - py(zone.hi)} fill={t.primary} opacity={0.1} /> : null}
        {area ? <Path d={area} fill={t.primary} opacity={0.12} /> : null}
        <Path d={line} fill="none" stroke={t.primary} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        {points.slice(0, -1).map((p) => <Circle key={p.iso} cx={px(p.x)} cy={py(p.y)} r={3.5} fill={t.primary} />)}
        {goal != null ? (
          <>
            <Line x1={pad.l} x2={width - pad.r} y1={py(goal)} y2={py(goal)} stroke={t.warn} strokeWidth={1.5} strokeDasharray="5 4" />
            <Rect x={width - pad.r - gw} y={gy} width={gw} height={18} rx={9} fill={t.card} stroke={t.warn} strokeWidth={1} />
            <SvgText x={width - pad.r - gw / 2} y={gy + 13} fontSize={11} fontWeight="600" fill={t.warn} textAnchor="middle">{goalText}</SvgText>
          </>
        ) : null}
        <Circle cx={lx} cy={ly} r={6} fill={t.card} stroke={t.primary} strokeWidth={3} />
        <Rect x={vx} y={vy} width={vw} height={20} rx={10} fill={t.text} />
        <SvgText x={vx + vw / 2} y={vy + 14} fontSize={12} fontWeight="700" fill={t.card} textAnchor="middle">{valueText}</SvgText>
        {xLabels.map((p, i) => (
          <SvgText key={`x${p.iso}`} x={xLabels.length === 1 ? px(p.x) : i === 0 ? pad.l : i === xLabels.length - 1 ? width - pad.r : px(p.x)} y={height - 6} fontSize={11} fill={t.muted}
            textAnchor={xLabels.length === 1 ? "middle" : i === 0 ? "start" : i === xLabels.length - 1 ? "end" : "middle"}>{shortDate(p.iso)}</SvgText>
        ))}
      </Svg>
    </View>
  );
}

const PREVIEW = 8;

/** Weigh-ins newest first, each with its change since the one before. Long press deletes. */
export function WeightHistory({ list, units, direction, today, onDelete }: { list: WeighIn[]; units: UnitSystem; direction: number; today: string; onDelete: (w: WeighIn) => void }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const tones = useTone();
  const [all, setAll] = useState(false);
  const changes = deltas(list);
  const rows = all ? list : list.slice(0, PREVIEW);

  return (
    <View style={{ backgroundColor: t.card, borderRadius: 24, borderWidth: 1, borderColor: t.border, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm }}>
      <Text variant="heading" style={{ fontSize: 16, marginBottom: 4 }}>{tr("screens.weight.history")}</Text>
      {rows.map((w, i) => {
        const d = changes[i];
        const c = d != null ? tones[changeTone(d, direction)] : null;
        return (
          <Pressable key={w.id} onLongPress={() => onDelete(w)} accessibilityHint={tr("screens.weight.deleteHint")}
            style={{ flexDirection: "row", alignItems: "center", paddingVertical: 11, borderTopWidth: 1, borderTopColor: t.border, gap: spacing.sm }}>
            <Text style={{ flex: 1, fontSize: 15 }}>{formatDay(w.measured_on, today)}</Text>
            {d != null && c ? (
              <View style={{ backgroundColor: c.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text style={{ color: c.fg, fontSize: 12, fontWeight: "600" }}>{weightDelta(d, units)}</Text>
              </View>
            ) : null}
            <Text style={{ fontSize: 15, fontWeight: "700", minWidth: 72, textAlign: "right" }}>{formatWeight(w.weight_kg, units)}</Text>
          </Pressable>
        );
      })}
      {list.length > PREVIEW ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border }}>
          <Text style={{ color: t.accentText, fontWeight: "600", textAlign: "center" }}>
            {all ? tr("screens.weight.showLess") : tr("screens.weight.showAll", { count: list.length })}
          </Text>
        </Pressable>
      ) : null}
      <Text variant="caption" style={{ fontSize: 12, paddingVertical: 6 }}>{tr("screens.weight.deleteHint")}</Text>
    </View>
  );
}

/** Small shortcut tile (waist, photos). */
export function Shortcut({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: t.card, borderRadius: 16, borderWidth: 1, borderColor: t.border, paddingVertical: 12 }}>
      <Ionicons name={icon} size={17} color={t.text} />
      <Text style={{ fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
