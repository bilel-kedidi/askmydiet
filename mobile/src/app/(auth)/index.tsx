import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Image, View } from "react-native";

import { Button, Screen, Text, spacing } from "@/ui";

// Signed-out users land on "/" (the signed-in "/" is Today, guarded away from them): a welcome before the forms.
export default function Welcome() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen
      scroll={false}
      footer={
        <>
          <Button title={t("auth.welcome.getStarted")} onPress={() => router.push("/signup")} />
          <Button title={t("auth.welcome.haveAccount")} variant="secondary" onPress={() => router.push("/login")} />
        </>
      }
    >
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg }}>
        <Image source={require("../../../assets/icon.png")} accessibilityIgnoresInvertColors style={{ width: 120, height: 120, borderRadius: 28 }} />
        <Text variant="title" style={{ textAlign: "center" }}>{t("auth.welcome.title")}</Text>
        <Text muted style={{ textAlign: "center" }}>{t("auth.welcome.tagline")}</Text>
      </View>
    </Screen>
  );
}
