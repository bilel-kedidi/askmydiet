import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useDashboard } from "@/api/hooks";
import { Text, useTheme } from "@/ui";

const SIZE = 64;
const STROKE = 5;
const R = (SIZE - STROKE) / 2 - 3;
const C = 2 * Math.PI * R;

/**
 * The raised centre tab: opens Meals and wraps today's calories in a ring. The number inside is what's left to eat; over the
 * target the ring turns to the warning colour and the number shows how far over.
 */
export function MealsTabButton({ onPress, accessibilityState }: { onPress?: (e: GestureResponderEvent) => void; accessibilityState?: { selected?: boolean } }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const cal = useDashboard().data?.calories;
  const selected = !!accessibilityState?.selected;
  const target = cal?.target ?? 0;
  const eaten = cal?.consumed ?? 0;
  const over = target > 0 && eaten > target;
  const fraction = target > 0 ? Math.min(1, eaten / target) : 0;
  const color = over ? t.warn : t.primary;
  const value = target > 0 ? (over ? `+${Math.round(eaten - target)}` : String(Math.round(target - eaten))) : "";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${tr("screens.tabs.meals")}, ${value} ${tr("screens.kcal")} ${over ? tr("ring.over") : tr("ring.left")}` : tr("screens.tabs.meals")}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={() => router.push("/add-meal")}
      style={{ flex: 1, alignItems: "center", marginTop: -22 }}
    >
      <View style={{ width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" }}>
        <Svg width={SIZE} height={SIZE} style={{ position: "absolute" }}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - 1} fill={selected ? t.tint : t.card} stroke={t.border} strokeWidth={1} />
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={over ? color : t.track} strokeWidth={STROKE} fill="none" />
          {fraction > 0 && !over ? (
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={color} strokeWidth={STROKE} strokeLinecap="round" fill="none" strokeDasharray={`${fraction * C} ${C}`} rotation={-90} origin={`${SIZE / 2}, ${SIZE / 2}`} />
          ) : null}
        </Svg>
        {value ? <Text style={{ fontSize: 14, fontWeight: "700", color: selected || over ? color : t.text }}>{value}</Text> : <Text style={{ fontSize: 22 }}>🍽</Text>}
        {value ? <Text style={{ fontSize: 10, color: t.muted, marginTop: -2 }}>{over ? tr("ring.over") : tr("ring.left")}</Text> : null}
      </View>
      <Text style={{ fontSize: 11, fontWeight: "500", color: selected ? t.primary : t.muted, marginTop: 2 }}>{tr("screens.tabs.meals")}</Text>
    </Pressable>
  );
}
