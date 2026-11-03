import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { gradient, useTheme } from "./theme";

/** A progress ring (0 to 1) with a gradient stroke and room for content in the middle. */
export function Ring({ size, stroke, progress, colors = [gradient.from, gradient.mid], over, children }: {
  size: number; stroke: number; progress: number; colors?: [string, string]; over?: boolean; children?: ReactNode;
}) {
  const t = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, progress)) * c;
  const [from, to] = over ? [t.warn, t.warn] : colors;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.track} strokeWidth={stroke} fill="none" />
        {filled > 0 ? (
          <Circle
            cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth={stroke} strokeLinecap="round" fill="none"
            strokeDasharray={`${filled} ${c}`} rotation={-90} origin={`${size / 2}, ${size / 2}`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}
