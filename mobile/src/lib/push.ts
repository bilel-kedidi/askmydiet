import { t } from "@/i18n";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";

import { api } from "@/api/client";
import { notifications } from "@/lib/notifications";

/**
 * Asks for permission and registers this device's Expo push token with the API.
 * Returns the token, or null when push isn't possible (simulator, denied, no EAS projectId).
 */
export async function registerForPush(): Promise<string | null> {
  const Notifications = notifications();
  if (!Device.isDevice || !Notifications) return null;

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
