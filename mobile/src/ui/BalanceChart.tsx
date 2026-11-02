import { View } from "react-native";
import Svg, { G, Rect, Text as SvgText } from "react-native-svg";

import type { EnergyDay } from "@/api/types";
import { t as tr } from "@/i18n";
import { useTheme } from "./theme";

/**
 * Calories eaten (left bar) beside calories burned (right bar), one pair per day, oldest first. The eaten bar is green
 * on a loss day, red on a gain day and grey when it is even or there is no verdict; the burned bar is neutral.
 */
export function BalanceChart({ days, width = 320, height = 150 }: { days: EnergyDay[]; width?: number; height?: number }) {
  const t = useTheme();
  if (days.length === 0) return null;

  const pad = { l: 34, r: 6, t: 8, b: 20 };
  const top = Math.max(500, Math.ceil(Math.max(...days.flatMap((d) => [d.eaten, d.burned ?? 0])) / 500) * 500);
  const slot = (width - pad.l - pad.r) / days.length;
  const bar = Math.min(slot * 0.4, 14);
  const h = (v: number) => (v / top) * (height - pad.t - pad.b);
  const base = height - pad.b;
  const colour = { loss: t.primary, gain: t.danger, even: t.muted } as const;

  return (
    <View accessible accessibilityLabel={tr("energy.chartLabel")}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, top / 2, top].map((v) => (
          <SvgText key={v} x={0} y={base - h(v) + 4} fontSize={10} fill={t.muted}>{v}</SvgText>
        ))}
        {days.map((d, i) => {
          const x0 = pad.l + i * slot + (slot - 2 * bar) / 2;
          return (
            <G key={d.date}>
              {d.eaten > 0 ? <Rect x={x0} y={base - h(d.eaten)} width={bar} height={h(d.eaten)} rx={2} fill={d.kind ? colour[d.kind] : t.muted} opacity={d.kind ? 1 : 0.4} /> : null}
              {d.burned ? <Rect x={x0 + bar} y={base - h(d.burned)} width={bar} height={h(d.burned)} rx={2} fill={t.track} /> : null}
            </G>
          );
        })}
        <SvgText x={pad.l} y={height - 4} fontSize={10} fill={t.muted}>{days[0].date.slice(5)}</SvgText>
        <SvgText x={width - pad.r} y={height - 4} fontSize={10} fill={t.muted} textAnchor="end">{days[days.length - 1].date.slice(5)}</SvgText>
      </Svg>
    </View>
  );
}
