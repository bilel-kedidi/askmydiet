import { Redirect, Stack, usePathname, useRouter } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator } from "react-native";

import { useProfile } from "@/api/hooks";
import { isProfileComplete } from "@/lib/profile";
import { useHealthSyncOnForeground } from "@/health/useHealthSync";
import { registerForPush } from "@/lib/push";
import { LocaleSync } from "@/i18n/LocaleSync";
import { TimeZoneSync } from "@/lib/TimeZoneSync";
import { notifications } from "@/lib/notifications";
import { PurchasesBridge } from "@/purchases/PurchasesBridge";
import { WidgetSync } from "@/widgets/WidgetSync";
import { OfflineSync } from "@/ui/OfflineSync";
import { PremiumInvite } from "@/ui/PremiumInvite";
import { PromoPopup } from "@/ui/PromoPopup";
import { Centered, QueryState, useTheme } from "@/ui";

export default function AppLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const { data: profile, isPending, error, refetch } = useProfile();
  const pathname = usePathname();
  const router = useRouter();
  const complete = isProfileComplete(profile);
  useHealthSyncOnForeground();

  // Ask for notification permission once the user has finished onboarding, not on first launch.
  useEffect(() => {
    if (complete) registerForPush().catch(() => {});
  }, [complete]);

  // Tapping a coach check-in opens the chat; the trial-ending reminder opens the paywall.
  useEffect(() => {
    const Notifications = notifications();
    if (!Notifications) return;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const type = response.notification.request.content.data?.type;
      if (type === "coach_checkin") router.push("/coach");
      else if (type === "trial_ending") router.push("/paywall");
      else if (type === "reminder" && response.notification.request.content.data?.kind === "meal") {
        // "Snap a photo of your meal": straight to the camera for the right meal.
        const mealType = response.notification.request.content.data?.meal_type;
        router.push({ pathname: "/add-meal", params: { photo: "1", ...(typeof mealType === "string" ? { meal_type: mealType } : {}) } });
      }
    });
    return () => sub.remove();
  }, [router]);

  if (isPending) return <Centered><ActivityIndicator /></Centered>;
  if (error) return <Centered><QueryState error={error} onRetry={refetch} /></Centered>;
  if (!isProfileComplete(profile) && pathname !== "/onboarding") return <Redirect href="/onboarding" />;

  return (
    <>
    <PurchasesBridge />
    <OfflineSync />
    <WidgetSync />
    <PromoPopup />
    <PremiumInvite />
    <LocaleSync />
    <TimeZoneSync />
    <Stack screenOptions={{ headerBackTitle: tr("auth.titles.back"), headerStyle: { backgroundColor: t.bg }, headerTintColor: t.text }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ title: tr("onboarding.goalTitle"), gestureEnabled: isProfileComplete(profile) }} />
      <Stack.Screen name="add-meal" options={{ title: tr("screens.today.logMeal"), presentation: "modal" }} />
      <Stack.Screen name="add-workout" options={{ title: tr("screens.today.logWorkout"), presentation: "modal" }} />
      <Stack.Screen name="add-weight" options={{ title: tr("screens.weight.logWeight"), presentation: "modal" }} />
      <Stack.Screen name="add-waist" options={{ title: tr("waist.title"), presentation: "modal" }} />
      <Stack.Screen name="progress-photos" options={{ title: tr("screens.progressPhotos.title") }} />
      <Stack.Screen name="add-progress-photo" options={{ title: tr("screens.progressPhotos.add"), presentation: "modal" }} />
      <Stack.Screen name="join" options={{ title: tr("coachLink.title"), presentation: "modal" }} />
      <Stack.Screen name="nutrition" options={{ title: tr("nutrition.title") }} />
      <Stack.Screen name="plan" options={{ title: tr("screens.settings.dailyPlan") }} />
      <Stack.Screen name="plan-item" options={{ title: tr("screens.headers.planItem"), presentation: "modal" }} />
      <Stack.Screen name="paywall" options={{ title: "Premium", presentation: "modal" }} />
      <Stack.Screen name="quick-water" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="workouts" options={{ title: tr("screens.tabs.workouts") }} />
      <Stack.Screen name="weight" options={{ title: tr("screens.tabs.weight") }} />
      <Stack.Screen name="promo" options={{ headerShown: false, presentation: "fullScreenModal" }} />
      <Stack.Screen name="challenges" options={{ title: tr("challenges.title") }} />
      <Stack.Screen name="steps" options={{ title: tr("steps.title") }} />
      <Stack.Screen name="health" options={{ title: tr("screens.settings.health") }} />
      <Stack.Screen name="recipes" options={{ title: tr("recipes.title") }} />
      <Stack.Screen name="recipe" options={{ title: tr("recipes.title") }} />
      <Stack.Screen name="recipe-catalog" options={{ title: tr("recipeCatalog.title") }} />
      <Stack.Screen name="reminders" options={{ title: tr("screens.settings.reminders") }} />
      <Stack.Screen name="reminder-item" options={{ title: tr("screens.headers.reminder"), presentation: "modal" }} />
    </Stack>
    </>
  );
}
