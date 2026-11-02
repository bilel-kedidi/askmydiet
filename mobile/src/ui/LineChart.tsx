import { t as tr } from "@/i18n";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";

import { useTheme } from "./theme";

type Point = { x: number; y: number };

/** Minimal weight chart: line + dots, optional dashed target line. `points` must be sorted by x. */
export function LineChart({ points, target, width = 320, height = 160, label }: { points: Point[]; target?: number | null; width?: number; height?: number; label?: string }) {
  const t = useTheme();
  if (points.length === 0) return null;

  const pad = { l: 36, r: 12, t: 12, b: 12 };
  const ys = [...points.map((p) => p.y), ...(target != null ? [target] : [])];
  const lo = Math.floor(Math.min(...ys) - 1);
  const hi = Math.ceil(Math.max(...ys) + 1);
  const x0 = points[0].x;
  const xSpan = Math.max(points[points.length - 1].x - x0, 1);
  const px = (x: number) => (points.length === 1 ? width / 2 : pad.l + ((x - x0) / xSpan) * (width - pad.l - pad.r));
  const py = (y: number) => pad.t + (1 - (y - lo) / (hi - lo)) * (height - pad.t - pad.b);

  return (
    <View accessibilityLabel={label ?? tr("common.weightChart")} accessible>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <SvgText key={v} x={0} y={py(v) + 4} fontSize={10} fill={t.muted}>{Math.round(v)}</SvgText>
        ))}
        {target != null ? <Line x1={pad.l} x2={width - pad.r} y1={py(target)} y2={py(target)} stroke={t.warn} strokeWidth={1} strokeDasharray="4 4" /> : null}
        <Polyline points={points.map((p) => `${px(p.x)},${py(p.y)}`).join(" ")} fill="none" stroke={t.primary} strokeWidth={2.5} />
        {points.map((p) => <Circle key={p.x} cx={px(p.x)} cy={py(p.y)} r={3.5} fill={t.primary} />)}
      </Svg>
    </View>
  );
}
