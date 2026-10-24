import { Stack } from "expo-router";

import { useTheme } from "@/ui";

export default function AuthLayout() {
  const t = useTheme();
  return (
    <Stack screenOptions={{ headerBackTitle: "Back", headerStyle: { backgroundColor: t.bg }, headerTintColor: t.text, headerShadowVisible: false }}>
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="signup" options={{ title: "Create account" }} />
      <Stack.Screen name="forgot-password" options={{ title: "Forgot password" }} />
      <Stack.Screen name="reset-password" options={{ title: "New password" }} />
    </Stack>
  );
}
