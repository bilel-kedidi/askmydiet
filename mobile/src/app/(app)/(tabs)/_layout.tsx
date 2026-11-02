import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";

import { useTheme } from "@/ui";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const icon = (name: IconName) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={name} size={size} color={color as string} />;

export default function TabsLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: t.primary, tabBarInactiveTintColor: t.muted, headerStyle: { backgroundColor: t.bg }, headerTintColor: t.text, tabBarStyle: { backgroundColor: t.card } }}>
      <Tabs.Screen name="index" options={{ title: tr("screens.tabs.today"), tabBarIcon: icon("today-outline") }} />
      <Tabs.Screen name="coach" options={{ title: tr("screens.tabs.coach"), tabBarIcon: icon("chatbubble-ellipses-outline") }} />
      <Tabs.Screen name="meals" options={{ title: tr("screens.tabs.meals"), tabBarIcon: icon("restaurant-outline") }} />
      <Tabs.Screen name="workouts" options={{ title: tr("screens.tabs.workouts"), tabBarIcon: icon("barbell-outline") }} />
      <Tabs.Screen name="weight" options={{ title: tr("screens.tabs.weight"), tabBarIcon: icon("trending-down-outline") }} />
      <Tabs.Screen name="settings" options={{ title: tr("screens.tabs.settings"), tabBarIcon: icon("settings-outline") }} />
    </Tabs>
  );
}
