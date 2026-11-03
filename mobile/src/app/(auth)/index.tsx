import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, Image, Pressable, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { Button, Text, spacing, useTheme } from "@/ui";
import { LegalLinks } from "@/ui/LegalLinks";
import { WelcomeBackdrop } from "@/ui/WelcomeBackdrop";

const SLIDES = [
  { key: "slide1", image: require("../../../assets/onboarding/slide-1.jpg") },
  { key: "slide2", image: require("../../../assets/onboarding/slide-2.jpg") },
  { key: "slide3", image: require("../../../assets/onboarding/slide-3.jpg") },
] as const;

const GAP = spacing.md;

function NextButton({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}>
      <Svg width={72} height={72} viewBox="0 0 72 72">
        <Defs>
          <LinearGradient id="next" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#5BA8D8" />
            <Stop offset="0.55" stopColor="#2FB67C" />
            <Stop offset="1" stopColor="#D8E86A" />
          </LinearGradient>
        </Defs>
        <Circle cx="36" cy="36" r="36" fill="url(#next)" />
        <Path d="M31 24 L43 36 L31 48" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Pressable>
  );
}

// Signed-out users land on "/" (the signed-in "/" is Today, guarded away from them): a short intro before the forms.
export default function Welcome() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const list = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  const cardWidth = Math.round(width * 0.78);
  const cardHeight = Math.round(cardWidth * 0.85);
  const step = cardWidth + GAP;
  const last = index === SLIDES.length - 1;
  const slide = SLIDES[index];

  const goTo = (i: number) => list.current?.scrollToOffset({ offset: i * step, animated: true });
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setIndex(Math.max(0, Math.min(SLIDES.length - 1, Math.round(e.nativeEvent.contentOffset.x / step))));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
      <WelcomeBackdrop />
      <View style={{ height: 40, alignItems: "flex-end", justifyContent: "center", paddingHorizontal: spacing.xl }}>
        {last ? null : (
          <Pressable accessibilityRole="button" onPress={() => goTo(SLIDES.length - 1)} hitSlop={12}>
            <Text muted>{t("auth.welcome.skip")}</Text>
          </Pressable>
        )}
      </View>

      <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.md, minHeight: 150 }}>
        <Text variant="title" style={{ textAlign: "center", fontSize: 32, lineHeight: 38 }}>{t(`auth.welcome.${slide.key}Title`)}</Text>
        <Text muted style={{ textAlign: "center" }}>{t(`auth.welcome.${slide.key}Body`)}</Text>
      </View>

      <View>
        <FlatList
          ref={list}
          horizontal
          data={SLIDES}
          keyExtractor={(s) => s.key}
          showsHorizontalScrollIndicator={false}
          snapToInterval={step}
          decelerationRate="fast"
          onMomentumScrollEnd={onScrollEnd}
          contentContainerStyle={{ paddingHorizontal: (width - cardWidth) / 2, paddingVertical: spacing.lg + spacing.xs, gap: GAP }}
          getItemLayout={(_, i) => ({ length: step, offset: step * i, index: i })}
          renderItem={({ item }) => (
            // The shadow sits on a wrapper: an image that clips its own corners would clip the shadow too.
            <View style={{ width: cardWidth, height: cardHeight, borderRadius: 28, backgroundColor: theme.card, shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 14 }}>
              <Image source={item.image} accessibilityIgnoresInvertColors style={{ width: "100%", height: "100%", borderRadius: 28 }} resizeMode="cover" />
            </View>
          )}
        />
      </View>

      <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.sm, marginTop: spacing.xs }}>
        {SLIDES.map((s, i) => (
          <View key={s.key} style={{ width: i === index ? 16 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? theme.text : theme.track }} />
        ))}
      </View>

      <View style={{ flex: 1 }} />

      <View style={{ paddingHorizontal: spacing.xl, gap: spacing.md, alignItems: "stretch" }}>
        {last ? (
          <>
            <Button title={t("auth.welcome.getStarted")} onPress={() => router.push("/start")} />
            <Button title={t("auth.welcome.haveAccount")} variant="secondary" onPress={() => router.push("/login")} />
          </>
        ) : (
          <View style={{ alignItems: "center" }}>
            <NextButton label={t("auth.welcome.next")} onPress={() => goTo(index + 1)} />
          </View>
        )}
        <View style={{ gap: spacing.xs, alignItems: "center", marginTop: spacing.sm }}>
          <Text variant="caption">{t("auth.welcome.agreeTo")}</Text>
          <LegalLinks />
        </View>
      </View>
    </View>
  );
}
