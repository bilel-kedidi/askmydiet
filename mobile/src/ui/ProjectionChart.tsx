import { View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from "react-native-svg";

import { t as tr } from "@/i18n";
import { formatLongDate } from "@/lib/goal";
import { formatWeight } from "@/lib/units";
import type { UnitSystem } from "@/api/types";
import { useTheme } from "./theme";

/**
 * Small "where you're heading" chart for onboarding: a smooth curve with a soft filled area from today's weight to the
 * target weight on the estimated date, with both ends labelled. The curve starts steep and flattens, which is how loss
 * usually goes; the date itself still comes from the steady-pace estimate. Weights are in kg; labels follow `units`.
 */
export function ProjectionChart({ startKg, targetKg, endDate, units, width = 320, height = 120 }: { startKg: number; targetKg: number; endDate: string; units: UnitSystem; width?: number; height?: number }) {
  const t = useTheme();
  const pad = { l: 12, r: 12, t: 22, b: 30 };
  const x0 = pad.l + 4;
  const x1 = width - pad.r - 4;
  const lo = Math.min(startKg, targetKg);
  const hi = Math.max(startKg, targetKg);
  const py = (kg: number) => (hi === lo ? height / 2 : pad.t + ((hi - kg) / (hi - lo)) * (height - pad.t - pad.b));
  const y0 = py(startKg);
  const y1 = py(targetKg);
  const base = height - pad.b;
  // Drops fastest at the start and levels off toward the target, as real progress tends to (a lighter body burns less,
  // so the same calorie target is a smaller deficit later). Same start and end as the steady-pace estimate.
  const w = x1 - x0;
  const curve = `M ${x0} ${y0} C ${x0 + w * 0.22} ${y0 + (y1 - y0) * 0.72}, ${x0 + w * 0.5} ${y1}, ${x1} ${y1}`;
  const area = `${curve} L ${x1} ${base} L ${x0} ${base} Z`;
  const label = tr("onboarding.chartLabel", { from: formatWeight(startKg, units), to: formatWeight(targetKg, units), date: formatLongDate(endDate) });

  return (
    <View accessible accessibilityLabel={label}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="proj-fill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={t.primary} stopOpacity={0.28} />
            <Stop offset="1" stopColor={t.primary} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        {[0, 1, 2, 3].map((i) => {
          const y = pad.t + ((base - pad.t) * i) / 3;
          return <Line key={i} x1={x0} x2={x1} y1={y} y2={y} stroke={t.border} strokeWidth={1} />;
        })}
        <Path d={area} fill="url(#proj-fill)" />
        <Line x1={x0} x2={x1} y1={y1} y2={y1} stroke={t.warn} strokeWidth={1} strokeDasharray="4 4" />
        <Path d={curve} fill="none" stroke={t.primary} strokeWidth={3} strokeLinecap="round" />
        <Circle cx={x0} cy={y0} r={5} fill={t.primary} />
        <Circle cx={x1} cy={y1} r={5} fill={t.primary} />
        <SvgText x={x0} y={y0 - 10} fontSize={12} fontWeight="600" fill={t.text}>{formatWeight(startKg, units)}</SvgText>
        <SvgText x={x1} y={y1 - 10} fontSize={12} fontWeight="600" fill={t.text} textAnchor="end">{formatWeight(targetKg, units)}</SvgText>
        <SvgText x={x0} y={height - 8} fontSize={11} fill={t.muted}>{tr("onboarding.chartToday")}</SvgText>
        <SvgText x={x1} y={height - 8} fontSize={11} fill={t.muted} textAnchor="end">{formatLongDate(endDate)}</SvgText>
      </Svg>
    </View>
  );
}
