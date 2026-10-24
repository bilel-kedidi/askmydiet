import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

import { createHealthConnectProvider } from "./healthConnect";
import { createHealthKitProvider } from "./healthKit";
import type { HealthProvider } from "./types";

export type { Availability, HealthProvider, HealthSourceId } from "./types";

let cached: HealthProvider | null | undefined;

/**
 * The health platform for this device, or null when there isn't one the app can use: Expo Go (native health modules
 * need a development build).
 */
export function getHealthProvider(): HealthProvider | null {
  if (cached !== undefined) return cached;
  cached = null;

  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return cached; // Expo Go
  if (Platform.OS === "android") {
    try {
      // Required lazily so a missing native module can never crash app start.
      cached = createHealthConnectProvider(require("react-native-health-connect"), Constants.expoConfig?.android?.package);
    } catch {
      cached = null;
    }
  }
  if (Platform.OS === "ios") {
    try {
      cached = createHealthKitProvider(require("@kingstinct/react-native-healthkit"), Constants.expoConfig?.ios?.bundleIdentifier);
    } catch {
      cached = null;
    }
  }
  return cached;
}

/** Why there is no provider, for the connect screen. */
export function healthUnavailableReason(): string {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return "Health sync needs the full app build; it isn't available in Expo Go.";
  return "Health sync isn't available on this device.";
}
