import { useIsDark } from "@/stores/appearance";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, Image, Pressable, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { Button, Text, spacing, useTheme } from "@/ui";
import { LegalLinks } from "@/ui/LegalLinks";
import { WelcomeBackdrop } from "@/ui/WelcomeBackdrop";

const SLIDES = [
  { key: "slide1", image: require("../../../assets/onboarding/slide-1.jpg") },
  { key: "slide2", image: require("../../../assets/onboarding/slide-2.jpg") },
  { key: "slide3", image: require("../../../assets/onboarding/slide-3.jpg") },
] as const;

const GAP = spacing.md;
// Height taken by everything around the photo (skip, title, dots, buttons, legal links), and the smallest useful photo.
const CHROME_HEIGHT = 500;
const MIN_CARD = 160;

function NextButton({ onPress, label }: { onPress: () => void; label: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, alignSelf: "stretch", minHeight: 56, borderRadius: 28, backgroundColor: theme.primary, shadowColor: theme.primary, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}
    >
      <Text style={{ color: theme.onPrimary, fontSize: 17, fontWeight: "700" }}>{label}</Text>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d="M9 5 L16 12 L9 19" stroke={theme.onPrimary} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Pressable>
  );
}

// Signed-out users land on "/" (the signed-in "/" is Today, guarded away from them): a short intro before the forms.
export default function Welcome() {
  const { t } = useTranslation();
  const theme = useTheme();
  const isDark = useIsDark();
  const soft = isDark ? theme.muted : "#4B5563";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  // Sized by width, but capped by height so the buttons stay on screen in landscape.
  const cardWidth = Math.round(Math.min(width * 0.78, Math.max(MIN_CARD, height - CHROME_HEIGHT - insets.top - insets.bottom)));
  const cardHeight = Math.round(cardWidth * 1.0);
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
        <Text style={{ textAlign: "center", color: soft }}>{t(`auth.welcome.${slide.key}Body`)}</Text>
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
          // Rotating or folding resizes the cards: once they are laid out, keep the current slide centred.
          onContentSizeChange={() => list.current?.scrollToOffset({ offset: index * step, animated: false })}
          getItemLayout={(_, i) => ({ length: step, offset: step * i, index: i })}
          renderItem={({ item }) => (
            // The shadow sits on a wrapper: an image that clips its own corners would clip the shadow too.
            <View style={{ width: cardWidth, height: cardHeight, borderRadius: 28, backgroundColor: theme.card, shadowColor: "#0B3B2A", shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 14 }}>
              <Image source={item.image} accessibilityIgnoresInvertColors style={{ width: "100%", height: "100%", borderRadius: 28 }} resizeMode="cover" />
            </View>
          )}
        />
      </View>

      <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.sm, marginTop: spacing.xs }}>
        {SLIDES.map((s, i) => (
          <View key={s.key} style={{ width: i === index ? 16 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? theme.text : isDark ? theme.track : "rgba(20,24,31,0.25)" }} />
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
          <View>
            <NextButton label={t("auth.welcome.next")} onPress={() => goTo(index + 1)} />
          </View>
        )}
        <View style={{ gap: spacing.xs, alignItems: "center", marginTop: spacing.sm }}>
          <Text variant="caption" style={{ color: soft }}>{t("auth.welcome.agreeTo")}</Text>
          <LegalLinks color={theme.text} />
        </View>
      </View>
    </View>
  );
}
