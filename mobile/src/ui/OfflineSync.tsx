import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { api } from "@/api/client";
import { offlineQueue } from "@/lib/offlineQueue";

const RETRY_MS = 30_000;

/** Sends the meals saved while offline: at start, when the app comes to the front, and every 30 s while any are waiting. Renders nothing. */
export function OfflineSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const run = async () => {
      if (!(await offlineQueue.size())) return;
      const sent = await offlineQueue.flush((meal_log) => api.post("/meal_logs", { meal_log }));
      if (sent) await qc.invalidateQueries();
    };
    void run();
    const sub = AppState.addEventListener("change", (state) => state === "active" && void run());
    const timer = setInterval(() => void run(), RETRY_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [qc]);
  return null;
}

/** How many meals are waiting to be sent. */
export function usePendingMeals() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => void offlineQueue.size().then(setCount);
    update();
    return offlineQueue.subscribe(update);
  }, []);
  return count;
}
