import { useEffect, useRef, type ComponentRef } from "react";
import { ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

import { Text, spacing, useTheme } from "@/ui";

const TICK = 10;

/**
 * A horizontal ruler: scroll to pick a value between `min` and `max`. Every `majorEvery` ticks is a long tick with a
 * label. `onChange` fires whenever the value under the centre line changes.
 */
export function Ruler({ value, min, max, step = 1, majorEvery = 10, label, accessibilityLabel, onChange }: {
  value: number; min: number; max: number; step?: number; majorEvery?: number; label?: (v: number) => string; accessibilityLabel: string; onChange: (v: number) => void;
}) {
  const t = useTheme();
  const { width: screen } = useWindowDimensions();
  const width = screen - 2 * spacing.lg - 2 * spacing.lg; // inside the screen padding and the card padding
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const emitted = useRef<number | null>(null);
  const count = Math.round((max - min) / step) + 1;
  const indexOf = (v: number) => Math.max(0, Math.min(count - 1, Math.round((v - min) / step)));

  // Follow outside changes (such as switching units), but not the ones this ruler just made while scrolling.
  useEffect(() => {
    if (emitted.current === value) return;
    ref.current?.scrollTo({ x: indexOf(value) * TICK, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, min, max, step]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const v = Math.round((min + indexOf(min + Math.round(e.nativeEvent.contentOffset.x / TICK) * step) * step) * 100) / 100;
    if (v === emitted.current) return;
    emitted.current = v;
    onChange(v);
  };

  return (
    <View style={{ height: 64 }} accessible accessibilityRole="adjustable" accessibilityLabel={accessibilityLabel} accessibilityValue={{ text: String(value) }}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={TICK}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={onScroll}
        contentOffset={{ x: indexOf(value) * TICK, y: 0 }}
        contentContainerStyle={{ paddingHorizontal: width / 2 - TICK / 2 }}
      >
        {Array.from({ length: count }, (_, i) => {
          const major = i % majorEvery === 0;
          const mid = !major && i % (majorEvery / 2) === 0;
          return (
            <View key={i} style={{ width: TICK, alignItems: "center" }}>
              <View style={{ width: major ? 2 : 1, height: major ? 36 : mid ? 26 : 18, backgroundColor: major ? t.text : t.muted, opacity: major ? 1 : 0.5 }} />
              {major ? <Text variant="caption" numberOfLines={1} style={{ width: 60, textAlign: "center", marginTop: 4 }}>{label ? label(min + i * step) : String(min + i * step)}</Text> : null}
            </View>
          );
        })}
      </ScrollView>
      <View pointerEvents="none" style={{ position: "absolute", left: width / 2 - 1, top: 0, width: 2, height: 38, borderRadius: 1, backgroundColor: t.text }} />
    </View>
  );
}
