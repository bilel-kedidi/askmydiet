import { useIsDark } from "@/stores/appearance";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

import { gradient } from "./theme";

type Blob = { color: string; x: number; y: number; r: number; dx: number; dy: number; duration: number };

// Large soft glows in the app's blue / green / yellow palette. Two of them drift slowly.
function blobs(w: number, h: number): Blob[] {
  return [
    { color: gradient.mid, x: w * 0.95, y: h * 0.08, r: w * 0.95, dx: -30, dy: 24, duration: 9000 },
    { color: gradient.from, x: w * 0.0, y: h * 0.55, r: w * 1.0, dx: 36, dy: -28, duration: 11000 },
    { color: gradient.to, x: w * 0.95, y: h * 0.98, r: w * 0.8, dx: -24, dy: -20, duration: 10000 },
  ];
}

function GlowView({ blob, animate, dark, id }: { blob: Blob; animate: boolean; dark: boolean; id: string }) {
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animate) {
      p.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, { toValue: 1, duration: blob.duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(p, { toValue: 0, duration: blob.duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, blob.duration, p]);

  const size = blob.r * 2;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: blob.x - blob.r,
        top: blob.y - blob.r,
        width: size,
        height: size,
        transform: [
          { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, blob.dx] }) },
          { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, blob.dy] }) },
        ],
      }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={blob.color} stopOpacity={dark ? 0.28 : 0.55} />
            <Stop offset="1" stopColor={blob.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** A soft sky-to-mint wash with slowly drifting colour glows behind the welcome content. Still when motion is reduced. */
export function WelcomeBackdrop() {
  const dark = useIsDark();
  const { width, height } = useWindowDimensions();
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

  const top = dark ? "#0E1116" : "#F4F9FF";
  const bottom = dark ? "#10201A" : "#E6F5EC";

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="1" stopColor={bottom} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#wash)" />
      </Svg>
      {blobs(width, height).map((b, i) => <GlowView key={i} blob={b} animate={animate} dark={dark} id={`glow${i}`} />)}
    </View>
  );
}
