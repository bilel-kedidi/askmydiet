import type * as NotificationsModule from "expo-notifications";

let cached: typeof NotificationsModule | null | undefined;

/**
 * expo-notifications, or null when its native code isn't there: Expo Go on Android doesn't ship it, and importing it
 * there throws at load time and takes the whole app down. A development build always has it. Push is simply off
 * where it's null.
 */
export function notifications(): typeof NotificationsModule | null {
  if (cached === undefined) {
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
