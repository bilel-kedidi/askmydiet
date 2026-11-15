import { t } from "@/i18n";
import { Children, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { buttonGradient, gradient, spacing, useTheme } from "./theme";

/**
 * Android draws edge to edge, so the keyboard sits on top of the page. Measure the view against the keyboard when it opens
 * and return how much to pad the bottom by so nothing stays hidden (header and tab bar included, whatever their height).
 */
export function useKeyboardPadding() {
  // measureInWindow starts below the status bar; the keyboard's position is measured from the top of the screen.
  const statusBar = useSafeAreaInsets().top;
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [padding, setPadding] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      ref.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => setPadding(Math.max(0, Math.round(y + statusBar + h - e.endCoordinates.screenY))));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setPadding(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [statusBar]);
  return { ref, padding };
}

export function Screen({ children, scroll = true, padded = true, footer }: { children: ReactNode; scroll?: boolean; padded?: boolean; footer?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const keyboard = useKeyboardPadding();
  const style = { backgroundColor: t.bg, flex: 1 };
  const content = { padding: padded ? spacing.lg : 0, gap: spacing.md, paddingBottom: footer ? spacing.lg : insets.bottom + spacing.xl };

  // Android draws edge to edge, so the keyboard covers the page instead of pushing it up: bring the field being typed in back into view.
  useEffect(() => {
    if (!scroll || Platform.OS !== "android") return;
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      setTimeout(() => {
        const input = TextInput.State.currentlyFocusedInput();
        const inner = scrollRef.current?.getInnerViewRef();
        if (!input || !inner) return;
        input.measureLayout(inner, (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 120), animated: true }), () => {});
      }, 150);
    });
    return () => sub.remove();
  }, [scroll]);

  const body = scroll ? (
    <ScrollView ref={scrollRef} style={style} contentContainerStyle={content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator>
      {children}
    </ScrollView>
  ) : (
    <View style={[style, content]}>{children}</View>
  );
  // The pinned action bar rides above the keyboard, so the primary buttons stay reachable.
  const page = footer ? (
    <View style={style}>
      {body}
      <View style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.md, backgroundColor: t.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }}>
        {footer}
      </View>
    </View>
  ) : body;
  return Platform.OS === "android" ? <View ref={keyboard.ref} collapsable={false} style={[style, { paddingBottom: keyboard.padding }]}>{page}</View> : page;
}

type Variant = "title" | "heading" | "body" | "caption";
const sizes: Record<Variant, { fontSize: number; fontWeight: "400" | "600" | "700" }> = {
  title: { fontSize: 28, fontWeight: "700" },
  heading: { fontSize: 18, fontWeight: "600" },
  body: { fontSize: 16, fontWeight: "400" },
  caption: { fontSize: 13, fontWeight: "400" },
};

export function Text({ variant = "body", muted, style, ...rest }: TextProps & { variant?: Variant; muted?: boolean }) {
  const t = useTheme();
  return <RNText {...rest} style={[sizes[variant], { color: muted || variant === "caption" ? t.muted : t.text }, style]} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.card, borderColor: t.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 24, padding: spacing.lg, gap: spacing.sm }, style]}>
      {children}
    </View>
  );
}

/** Soft blue to green to yellow fill that stretches over its parent. It measures itself: percentage sizes paint only part of it on Android. */
export function GradientFill() {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={buttonGradient.from} />
              <Stop offset="0.55" stopColor={buttonGradient.mid} />
              <Stop offset="1" stopColor={buttonGradient.to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill="url(#fill)" />
        </Svg>
      ) : null}
    </View>
  );
}

export function Button({
  title, onPress, loading, disabled, variant = "primary",
}: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean; variant?: "primary" | "secondary" | "danger" }) {
  const t = useTheme();
  const bg = variant === "danger" ? t.danger : variant === "secondary" ? t.card : "transparent";
  const fg = variant === "secondary" ? t.text : "#FFFFFF";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: bg, borderColor: t.border, borderWidth: variant === "secondary" ? 1 : 0, borderRadius: 999, overflow: "hidden",
        paddingVertical: 16, alignItems: "center", opacity: disabled || loading ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      {variant === "primary" ? <GradientFill /> : null}
      {loading ? <ActivityIndicator color={fg} /> : <RNText style={{ color: fg, fontSize: 16, fontWeight: "700" }}>{title}</RNText>}
    </Pressable>
  );
}

export function TextField({ label, error, hint, ...rest }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="caption">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        autoCapitalize="none"
        {...rest}
        style={{
          backgroundColor: t.card, color: t.text, borderColor: error ? t.danger : t.border, borderWidth: 1,
          borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16,
        }}
      />
      {error ? <Text variant="caption" style={{ color: t.danger }}>{error}</Text> : hint ? <Text variant="caption">{hint}</Text> : null}
    </View>
  );
}

export function ErrorText({ children }: { children?: string | null }) {
  const t = useTheme();
  return children ? <Text variant="caption" style={{ color: t.danger }}>{children}</Text> : null;
}

export function Segmented<T extends string>({
  label, options, value, onChange, center,
}: { label?: string; options: { value: T; label: string }[]; value: T | null | undefined; onChange: (v: T) => void; center?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? <Text variant="caption">{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, justifyContent: center ? "center" : "flex-start" }}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(o.value)}
              style={{
                minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 999, borderWidth: 1,
                borderColor: selected ? t.selectedBorder : t.border, backgroundColor: selected ? t.tint : t.card,
              }}
            >
              <RNText style={{ color: t.text, fontWeight: selected ? "700" : "500" }}>{o.label}</RNText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ProgressBar({ value, max, over, color }: { value: number; max: number; over?: boolean; color?: string }) {
  const t = useTheme();
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <View style={{ height: 10, borderRadius: 5, backgroundColor: t.track, overflow: "hidden" }}>
      <View style={{ width: `${pct}%`, height: "100%", borderRadius: 5, backgroundColor: over ? t.warn : (color ?? t.primary) }} />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }, style]}>{children}</View>;
}

/** Equal-width buttons side by side. */
export function ButtonRow({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: spacing.md }}>
      {Children.toArray(children).map((child, i) => <View key={i} style={{ flex: 1 }}>{child}</View>)}
    </View>
  );
}

export function LinkText({ children }: { children: string }) {
  const t = useTheme();
  return <RNText style={{ color: t.primary, fontSize: 15, fontWeight: "600", paddingVertical: spacing.xs }}>{children}</RNText>;
}

export function Centered({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.bg, padding: spacing.xl, gap: spacing.md }}>{children}</View>;
}

export function QueryState({ loading, error, onRetry }: { loading?: boolean; error?: Error | null; onRetry?: () => void }) {
  if (loading) return <ActivityIndicator style={{ marginVertical: spacing.xl }} />;
  if (error) return (
    <Card>
      <Text>{t("common.couldntLoad")}</Text>
      <Text variant="caption">{error.message}</Text>
      {onRetry ? <Button title={t("common.retry")} variant="secondary" onPress={onRetry} /> : null}
    </Card>
  );
  return null;
}

export { gradient, spacing, useTheme };
