import * as Application from "expo-application";
import { useCallback, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";

import { request } from "@/api/client";
import { type AppVersionInfo, type UpdateStatus, updateStatus } from "@/lib/appVersion";

export type AppUpdate = { status: UpdateStatus; info: AppVersionInfo | null; dismiss: () => void };

/**
 * Asks the server whether this build is still supported, at launch and every time the app returns to the foreground.
 * A failed check (offline, server down) never blocks the user: only a positive "too old" answer does.
 */
export function useAppUpdate(): AppUpdate {
  const [info, setInfo] = useState<AppVersionInfo | null>(null);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const current = Application.nativeApplicationVersion ?? "0.0.0";

  const check = useCallback(async () => {
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    try {
      setInfo(await request<AppVersionInfo>("GET", "/app_version", { query: { platform: Platform.OS }, auth: false }));
    } catch {
      // keep the last known answer
    }
  }, []);

  useEffect(() => {
    void check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && void check());
    return () => sub.remove();
  }, [check]);

  let status: UpdateStatus = info ? updateStatus(current, info) : "ok";
  if (status === "optional" && info && dismissedFor === info.latest) status = "ok"; // asked again for the next release
  return { status, info, dismiss: () => info && setDismissedFor(info.latest) };
}
