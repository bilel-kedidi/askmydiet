import { View } from "react-native";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";

import type { StepDay } from "@/api/types";
import { t as tr } from "@/i18n";
import { weekdayShort } from "@/lib/dates";
import { useTheme } from "./theme";

/** One bar per day, oldest first, with the daily goal as a dashed line. Days that reached it are solid, the others faded. */
export function StepsChart({ days, target, width = 320, height = 180 }: { days: StepDay[]; target: number | null; width?: number; height?: number }) {
  const t = useTheme();
  const pad = { l: 4, r: 4, t: 18, b: 20 };
  const top = Math.max(1000, target ?? 0, ...days.map((d) => d.steps ?? 0)) * 1.1;
  const slot = (width - pad.l - pad.r) / Math.max(1, days.length);
  const bar = Math.min(slot * 0.55, 28);
  const base = height - pad.b;
  const h = (v: number) => (v / top) * (base - pad.t);
  const short = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10_000 ? 0 : 1)}k` : String(v));
  const label = days.map((d) => `${weekdayShort(new Date(`${d.date}T12:00:00`).getDay())} ${d.steps ?? "—"}`).join(", ");

  return (
    <View accessible accessibilityLabel={`${tr("steps.chartLabel")}: ${label}`}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Drawn first, so the line passes behind the bars and their numbers. */}
        {target ? <Line x1={pad.l} x2={width - pad.r} y1={base - h(target)} y2={base - h(target)} stroke={t.text} strokeWidth={1.5} strokeDasharray="5 4" opacity={0.55} /> : null}
        {days.map((d, i) => {
          const x = pad.l + i * slot + (slot - bar) / 2;
          const steps = d.steps ?? 0;
          return [
            steps > 0 ? <Rect key={`b${d.date}`} x={x} y={base - h(steps)} width={bar} height={h(steps)} rx={5} fill={t.primary} opacity={!target || steps >= target ? 1 : 0.45} /> : null,
            // A card-coloured patch keeps the goal line from striking through the number.
            steps > 0 ? <Rect key={`l${d.date}`} x={x + bar / 2 - 13} y={base - h(steps) - 15} width={26} height={12} fill={t.card} /> : null,
            steps > 0 ? <SvgText key={`v${d.date}`} x={x + bar / 2} y={base - h(steps) - 5} fontSize={10} fill={t.muted} textAnchor="middle">{short(steps)}</SvgText> : null,
            <SvgText key={`d${d.date}`} x={x + bar / 2} y={height - 5} fontSize={10} fill={t.muted} textAnchor="middle">{weekdayShort(new Date(`${d.date}T12:00:00`).getDay())}</SvgText>,
          ];
        })}
        <Line x1={pad.l} x2={width - pad.r} y1={base} y2={base} stroke={t.track} strokeWidth={1} />
      </Svg>
    </View>
  );
}
