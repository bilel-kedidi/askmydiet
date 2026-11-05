import * as Application from "expo-application";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "device_id";

/**
 * A stable id for this physical device, used by the server to give the free trial once per device. Android's ANDROID_ID
 * survives uninstall/reinstall; on iOS a random id kept in the Keychain does (iOS keeps Keychain items across reinstalls).
 */
export async function deviceId(): Promise<string | undefined> {
  try {
    if (Platform.OS === "android") return Application.getAndroidId() || undefined;
    let id = await SecureStore.getItemAsync(KEY);
    if (!id) {
      id = `ios-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
      await SecureStore.setItemAsync(KEY, id);
    }
    return id;
  } catch {
    return undefined; // no id, no trial: the server fails closed
  }
}
