import { Platform } from "react-native";

import "@/i18n";

// The Android home-screen widget draws itself in a background task, so it has to be registered before the app starts.
if (Platform.OS === "android") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { registerWidgetTaskHandler } = require("react-native-android-widget") as typeof import("react-native-android-widget");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  registerWidgetTaskHandler((require("@/widgets/taskHandler") as typeof import("@/widgets/taskHandler")).widgetTaskHandler);
}

import "expo-router/entry";
