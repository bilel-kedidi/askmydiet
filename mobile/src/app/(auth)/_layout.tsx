import { Stack } from "expo-router";

import { useTranslation } from "react-i18next";

import { useTheme } from "@/ui";

export default function AuthLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <Stack screenOptions={{ headerBackTitle: tr("auth.titles.back"), headerStyle: { backgroundColor: t.bg }, headerTintColor: t.text, headerShadowVisible: false }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="signup" options={{ title: tr("auth.titles.signup") }} />
      <Stack.Screen name="forgot-password" options={{ title: tr("auth.titles.forgot") }} />
      <Stack.Screen name="reset-password" options={{ title: tr("auth.titles.reset") }} />
    </Stack>
  );
}
