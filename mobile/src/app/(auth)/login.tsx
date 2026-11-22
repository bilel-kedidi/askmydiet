import { useIsDark } from "@/stores/appearance";
import { Link } from "expo-router";
import { useTranslation } from "react-i18next";
import { Image, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/stores/auth";
import { LinkText, Text, spacing, useTheme } from "@/ui";
import { GoogleButton } from "@/ui/GoogleButton";
import { LegalLinks } from "@/ui/LegalLinks";
import { WelcomeBackdrop } from "@/ui/WelcomeBackdrop";

// Same soft green backdrop as the welcome screen, so signing in feels like part of the same intro.
export default function Login() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const soft = useIsDark() ? theme.muted : "#4B5563";
  const signInWithGoogle = useAuth((s) => s.signInWithGoogle);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
      <WelcomeBackdrop />
      <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: spacing.xl, gap: spacing.md }}>
        <Image source={require("../../../assets/icon.png")} accessibilityIgnoresInvertColors accessibilityLabel="AskMyDiet" style={{ width: 88, height: 88, borderRadius: 20, alignSelf: "center" }} />
        <Text variant="title" style={{ marginTop: spacing.sm, textAlign: "center", fontSize: 32, lineHeight: 38 }}>{t("auth.welcomeBack")}</Text>
        <Text style={{ textAlign: "center", color: soft, marginBottom: spacing.md }}>{t("auth.loginIntro")}</Text>
        <GoogleButton onPress={() => signInWithGoogle()} />
        <View style={{ alignItems: "center", marginTop: spacing.sm }}>
          <Link href="/start"><LinkText>{t("auth.newHere")}</LinkText></Link>
        </View>
      </View>
      <View style={{ gap: spacing.xs, alignItems: "center" }}>
        <Text variant="caption" style={{ color: soft }}>{t("auth.welcome.agreeTo")}</Text>
        <LegalLinks color={theme.text} />
      </View>
    </View>
  );
}
