import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, useWindowDimensions, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { clock, STAGES, stageIndex } from "@/lib/fasting";
import { Text, spacing } from "./index";
import { useTheme } from "./theme";

export const STAGE_ICONS: Record<(typeof STAGES)[number]["key"], React.ComponentProps<typeof Ionicons>["name"]> = {
  fed: "restaurant", sugar: "trending-down", fat: "flame", ketosis: "flash", renewal: "sparkles",
};

const STROKE = 28;
const MARKER = 34;
const CURRENT = 48;

/** Where the stage markers sit: one per stage that starts before the goal, clockwise from the top. */
export function dialMarkers(targetHours: number) {
  return STAGES.map((s, index) => ({ ...s, index })).filter((s) => s.from < targetHours).map((s) => ({ ...s, turn: s.from / targetHours }));
}

/**
 * The running fast as a ring: the arc fills towards the goal, each body stage has a marker where it starts, and the
 * current one is larger. Tapping a marker names its stage under the ring.
 */
/** `stages` false hides the body-stage markers and label (wellbeing mode: no "fat burning" framing). */
export function FastingDial({ elapsed, targetHours, stages = true }: { elapsed: number; targetHours: number; stages?: boolean }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const { width } = useWindowDimensions();
  const size = Math.min(width - spacing.lg * 2, 340);
  const centre = size / 2;
  const r = (size - CURRENT) / 2;
  const c = 2 * Math.PI * r;
  const total = targetHours * 3600;
  const fraction = Math.max(0, Math.min(1, elapsed / total));
  const reached = elapsed >= total;
  const markers = stages ? dialMarkers(targetHours) : [];
  // Past the last marker's stage (a goal reached late), the last one on the ring stays highlighted.
  const current = Math.min(stageIndex(elapsed), markers.length - 1);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = STAGES[picked ?? stageIndex(elapsed)] ?? STAGES[0];

  return (
    <View style={{ alignItems: "center", gap: spacing.md }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={{ position: "absolute" }}>
          <Circle cx={centre} cy={centre} r={r} stroke={t.tint} strokeWidth={STROKE} fill="none" />
          <Circle cx={centre} cy={centre} r={r - STROKE / 2} fill={t.card} />
          {fraction > 0 ? (
            <Circle cx={centre} cy={centre} r={r} stroke={t.primary} strokeWidth={STROKE} strokeLinecap="round" fill="none"
              strokeDasharray={`${fraction * c} ${c}`} rotation={-90} origin={`${centre}, ${centre}`} />
          ) : null}
        </Svg>

        <View style={{ position: "absolute", left: CURRENT, right: CURRENT, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 4 }}>
          <Text muted style={{ textTransform: "uppercase", letterSpacing: 1, fontSize: 14 }}>{reached ? tr("fasting.goalReached") : tr("fasting.remaining")}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 50, lineHeight: 60, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
            {clock(reached ? elapsed : total - elapsed)}
          </Text>
          <Text variant="caption">{tr("fasting.dialPercent", { pct: Math.floor(fraction * 100), n: targetHours })}</Text>
        </View>

        {markers.map((m) => {
          const isCurrent = m.index === current;
          const done = elapsed >= m.from * 3600;
          const d = isCurrent ? CURRENT : MARKER;
          const angle = m.turn * 2 * Math.PI - Math.PI / 2;
          return (
            <Pressable key={m.key} onPress={() => setPicked(picked === m.index ? null : m.index)} hitSlop={6}
              accessibilityRole="button" accessibilityState={{ selected: isCurrent }}
              accessibilityLabel={tr("fasting.dialMarker", { stage: tr(`fasting.stage.${m.key}`), n: m.from })}
              style={{ position: "absolute", left: centre + r * Math.cos(angle) - d / 2, top: centre + r * Math.sin(angle) - d / 2, width: d, height: d, borderRadius: d / 2,
                alignItems: "center", justifyContent: "center", backgroundColor: t.card, borderWidth: isCurrent ? 3 : 1, borderColor: isCurrent ? t.text : done ? t.primary : t.border, elevation: 3,
                shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } }}>
              <Ionicons name={STAGE_ICONS[m.key]} size={isCurrent ? 24 : 17} color={done ? t.primary : t.muted} />
            </Pressable>
          );
        })}
      </View>

      {stages ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: t.tint, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}>
        <Ionicons name={STAGE_ICONS[shown.key]} size={18} color={t.accentText} />
        <Text style={{ color: t.accentText, fontWeight: "700" }}>{tr(`fasting.stage.${shown.key}`)}</Text>
        <Text variant="caption">{shown.to === null ? `${shown.from} h+` : `${shown.from}–${shown.to} h`}</Text>
      </View> : null}
    </View>
  );
}
