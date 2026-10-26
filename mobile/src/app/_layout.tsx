import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import "@/i18n";
import { initMonitoring } from "@/lib/monitoring";
import { selectIsSignedIn, useAuth } from "@/stores/auth";
import { Centered } from "@/ui";
import { UpdateGate } from "@/updates/UpdateGate";

initMonitoring();

export default function RootLayout() {
  const { t: tr } = useTranslation();
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));
  const status = useAuth((s) => s.status);
  const signedIn = useAuth(selectIsSignedIn);
  const hydrate = useAuth((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Never show one user's cached data to the next.
  useEffect(() => {
    if (status === "signedOut") queryClient.clear();
  }, [status, queryClient]);

  if (status === "loading") {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }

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
