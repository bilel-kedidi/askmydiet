import { Platform } from "react-native";

import { cacheSnapshot } from "@/widgets/refresh";
import { SIGNED_OUT, type WidgetSnapshot } from "@/widgets/snapshot";

export const APP_GROUP = "group.com.askmydiet.app";

/**
 * Hands the latest numbers to the home-screen widgets: iOS reads them from the shared App Group, Android redraws its widget
 * right away. Does nothing where the native pieces are missing (Expo Go, tests, web).
 */
export async function publishWidgets(snap: WidgetSnapshot): Promise<void> {
  try {
    await cacheSnapshot(snap);
    if (Platform.OS === "ios") {
      const { ExtensionStorage } = await import("@bacons/apple-targets");
      new ExtensionStorage(APP_GROUP).set("snapshot", JSON.stringify(snap));
      ExtensionStorage.reloadWidget();
    } else if (Platform.OS === "android") {
      const { requestWidgetUpdate } = await import("react-native-android-widget");
      const { QuickWidget } = await import("@/widgets/QuickWidget");
      const { createElement } = await import("react");
      await requestWidgetUpdate({ widgetName: "QuickAdd", renderWidget: () => createElement(QuickWidget, { snap }), widgetNotFound: () => {} });
    }
  } catch {
    // widgets are a convenience
  }
}

export const clearWidgets = () => publishWidgets(SIGNED_OUT());
