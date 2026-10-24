import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

import { api } from "@/api/client";
import type { HealthStatus } from "@/api/types";
import { getHealthProvider } from "./index";
import { runHealthSync, type SyncSummary } from "./sync";

const MIN_INTERVAL_MS = 15 * 60_000;

/** Runs one sync and refreshes everything it can change. Returns null when there is no provider or no connection. */
export function useHealthSyncNow() {
  const qc = useQueryClient();
  const running = useRef(false);

  return useCallback(async (lastSyncedAt?: string | null): Promise<SyncSummary | null> => {
    const provider = getHealthProvider();
    if (!provider || running.current) return null;
    running.current = true;
    try {
      const summary = await runHealthSync(provider, { lastSyncedAt });
      await qc.invalidateQueries();
      return summary;
    } finally {
      running.current = false;
    }
  }, [qc]);
}

/** Syncs when the app is opened or brought to the foreground, at most every 15 minutes, only while connected. */
export function useHealthSyncOnForeground() {
  const syncNow = useHealthSyncNow();

  useEffect(() => {
    const check = async () => {
      try {
        const status = await api.get<HealthStatus>("/health");
        if (!status.connected) return;
        const last = status.last_synced_at ? new Date(status.last_synced_at).getTime() : 0;
        if (Date.now() - last > MIN_INTERVAL_MS) await syncNow(status.last_synced_at);
      } catch {
        // syncing is best-effort; the next foreground tries again
      }
    };
    void check();
    const sub = AppState.addEventListener("change", (state) => state === "active" && void check());
    return () => sub.remove();
  }, [syncNow]);
}
