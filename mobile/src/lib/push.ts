import { t } from "@/i18n";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { api } from "@/api/client";

// Show reminders as banners even when the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/**
 * Asks for permission and registers this device's Expo push token with the API.
 * Returns the token, or null when push isn't possible (simulator, denied, no EAS projectId).
 */
export async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", { name: t("common.channelReminders"), importance: Notifications.AndroidImportance.DEFAULT });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null; // needs `eas init`; see README

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.post("/devices", { device: { expo_push_token: token, platform: Platform.OS } });
  return token;
}
