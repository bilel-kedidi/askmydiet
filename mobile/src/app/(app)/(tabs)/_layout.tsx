import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import { useTheme } from "@/ui";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const icon = (name: IconName) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={name} size={size} color={color as string} />;

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: t.primary, headerStyle: { backgroundColor: t.bg }, headerTintColor: t.text, tabBarStyle: { backgroundColor: t.card } }}>
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon("today-outline") }} />
      <Tabs.Screen name="coach" options={{ title: "Coach", tabBarIcon: icon("chatbubble-ellipses-outline") }} />
      <Tabs.Screen name="meals" options={{ title: "Meals", tabBarIcon: icon("restaurant-outline") }} />
      <Tabs.Screen name="workouts" options={{ title: "Workouts", tabBarIcon: icon("barbell-outline") }} />
      <Tabs.Screen name="weight" options={{ title: "Weight", tabBarIcon: icon("trending-down-outline") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("settings-outline") }} />
    </Tabs>
  );
}
