import * as SecureStore from "expo-secure-store";

import { api, configureClient } from "@/api/client";
import type { CurrentFast, Dashboard, User } from "@/api/types";
import { tokenStorage } from "@/lib/tokenStorage";
import { buildSnapshot, SIGNED_OUT, type WidgetSnapshot } from "./snapshot";

const CACHE_KEY = "widget_snapshot";

export async function readCachedSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    return JSON.parse((await SecureStore.getItemAsync(CACHE_KEY)) ?? "null") as WidgetSnapshot | null;
  } catch {
    return null;
  }
}

export async function cacheSnapshot(snap: WidgetSnapshot): Promise<void> {
  try {
    await SecureStore.setItemAsync(CACHE_KEY, JSON.stringify(snap));
  } catch {
    // the widget just redraws from the network next time
  }
}

/**
 * For the headless Android widget task, which runs without the app: sign the API client in from the saved token and build a
 * fresh snapshot. Falls back to the last cached one when offline.
 */
export async function refreshSnapshot(): Promise<WidgetSnapshot> {
  const cached = await readCachedSnapshot();
  const token = await tokenStorage.get();
  if (!token) return SIGNED_OUT(cached?.units);
  configureClient({ token });
  try {
    const [dash, fast, user] = await Promise.all([api.get<Dashboard>("/dashboard"), api.get<CurrentFast>("/fasts/current"), cached ? null : api.get<User>("/account")]);
    const snap = buildSnapshot(dash, fast, cached?.units ?? user?.unit_system ?? "metric");
    await cacheSnapshot(snap);
    return snap;
  } catch {
    return cached ?? SIGNED_OUT();
  }
}

export async function addWaterFromWidget(ml: number): Promise<void> {
  const token = await tokenStorage.get();
  if (!token || !(ml > 0)) return;
  configureClient({ token });
  await api.post("/water_logs", { water_log: { amount_ml: ml } });
}
