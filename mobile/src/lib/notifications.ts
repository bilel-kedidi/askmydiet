import { requireOptionalNativeModule } from "expo-modules-core";
import type * as NotificationsModule from "expo-notifications";
import { Platform } from "react-native";

let cached: typeof NotificationsModule | null | undefined;

// A development app (Expo Go, or an older dev build) can lack the native code expo-notifications needs; importing it
// then logs a red error box even though the failure is caught below. Release builds always include it, so they never skip.
const nativeCodeMissing = () => __DEV__ && Platform.OS === "android" && !requireOptionalNativeModule("ExpoTopicSubscriptionModule");

/**
 * expo-notifications, or null when its native code isn't there: Expo Go on Android doesn't ship it, and importing it
 * there throws at load time and takes the whole app down. A development build always has it. Push is simply off
 * where it's null.
 */
export function notifications(): typeof NotificationsModule | null {
  if (cached === undefined) {
    if (nativeCodeMissing()) return (cached = null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cached = require("expo-notifications") as typeof NotificationsModule;
      cached.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
      });
    } catch {
      cached = null;
    }
  }
  return cached;
}
