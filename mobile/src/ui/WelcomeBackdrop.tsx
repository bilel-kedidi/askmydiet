import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Rect } from "react-native-svg";

import { Text } from "./index";
import { useTheme } from "./theme";

type Kind = "plate" | "dumbbell" | "kcal";
type Floater = { kind: Kind; left: `${number}%`; top: `${number}%`; size: number; travel: number; duration: number; delay: number; tilt: number };

// Plates and weights drift up; calories sink. Kept to the empty areas so they stay clear of the title and the photos.
const FLOATERS: Floater[] = [
  { kind: "plate", left: "6%", top: "70%", size: 54, travel: -70, duration: 7000, delay: 0, tilt: 14 },
  { kind: "kcal", left: "58%", top: "66%", size: 18, travel: 100, duration: 6500, delay: 900, tilt: 0 },
  { kind: "dumbbell", left: "72%", top: "76%", size: 62, travel: -60, duration: 8000, delay: 300, tilt: -18 },
  { kind: "kcal", left: "10%", top: "80%", size: 16, travel: 60, duration: 7200, delay: 2200, tilt: 0 },
  { kind: "plate", left: "84%", top: "62%", size: 40, travel: -80, duration: 7600, delay: 1500, tilt: -12 },
  { kind: "dumbbell", left: "4%", top: "58%", size: 50, travel: -70, duration: 8400, delay: 2800, tilt: 16 },
  { kind: "kcal", left: "68%", top: "5%", size: 17, travel: 100, duration: 6800, delay: 3400, tilt: 0 },
  { kind: "plate", left: "44%", top: "84%", size: 40, travel: -60, duration: 7800, delay: 4200, tilt: 10 },
];

const KCAL_LABELS = ["−250 kcal", "−120 kcal", "−80 kcal"];

function Icon({ kind, size, color, label }: { kind: Kind; size: number; color: string; label: string }) {
  if (kind === "kcal") return <Text style={{ color, fontSize: size, fontWeight: "700" }}>{label}</Text>;
  if (kind === "plate") {
    return (
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Circle cx="24" cy="24" r="21" fill="none" stroke={color} strokeWidth="3" />
        <Circle cx="24" cy="24" r="13" fill="none" stroke={color} strokeWidth="2" />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size * 0.5} viewBox="0 0 64 32">
      <Rect x="20" y="14" width="24" height="4" rx="2" fill={color} />
      <Rect x="12" y="6" width="7" height="20" rx="2" fill={color} />
      <Rect x="45" y="6" width="7" height="20" rx="2" fill={color} />
      <Rect x="4" y="10" width="7" height="12" rx="2" fill={color} />
      <Rect x="53" y="10" width="7" height="12" rx="2" fill={color} />
    </Svg>
  );
}

function FloaterView({ item, index, animate, color }: { item: Floater; index: number; animate: boolean; color: string }) {
  const progress = useRef(new Animated.Value(animate ? 0 : 0.5)).current;

  useEffect(() => {
    if (!animate) {
      progress.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(item.delay),
        Animated.timing(progress, { toValue: 1, duration: item.duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, item, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, item.travel] });
  const rotate = progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${item.tilt}deg`] });
  const opacity = progress.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 0.3, 0.3, 0] });

  return (
    <Animated.View style={{ position: "absolute", left: item.left, top: item.top, opacity, transform: [{ translateY }, { rotate }] }}>
      <Icon kind={item.kind} size={item.size} color={color} label={KCAL_LABELS[index % KCAL_LABELS.length]} />
    </Animated.View>
  );
}

/** Soft, slowly moving plates, weights and falling calorie counts behind the welcome content. Still when motion is reduced. */
export function WelcomeBackdrop() {
  const t = useTheme();
  const [animate, setAnimate] = useState(true);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => alive && setAnimate(!reduced)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => setAnimate(!reduced));
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      {FLOATERS.map((item, i) => <FloaterView key={i} item={item} index={i} animate={animate} color={t.primary} />)}
    </View>
  );
}
