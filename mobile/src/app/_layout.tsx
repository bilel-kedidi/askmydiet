import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { SafeAreaProvider } from "react-native-safe-area-context";

import "@/i18n";
import { queryClient } from "@/api/queryClient";
import { initMonitoring } from "@/lib/monitoring";
import { selectIsSignedIn, useAuth } from "@/stores/auth";
import { UpdateGate } from "@/updates/UpdateGate";

initMonitoring();
// Keep the native splash up until the saved session is read, so there is no blank frame before the first screen.
void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { t: tr } = useTranslation();
  const status = useAuth((s) => s.status);
  const signedIn = useAuth(selectIsSignedIn);
  const hydrate = useAuth((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (status !== "loading") void SplashScreen.hideAsync().catch(() => {});
  }, [status]);

  if (status === "loading") return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="auto" />
        <UpdateGate>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="confirm-email" options={{ headerShown: true, title: tr("auth.titles.confirmEmail"), headerBackVisible: false }} />
            <Stack.Protected guard={signedIn}>
              <Stack.Screen name="(app)" />
            </Stack.Protected>
            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="(auth)" />
            </Stack.Protected>
          </Stack>
        </UpdateGate>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
