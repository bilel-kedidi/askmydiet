import { File, Paths } from "expo-file-system";

import { ApiError } from "@/api/client";

/** A meal logged while the phone had no connection, waiting to be sent. */
export type QueuedMeal = { id: string; payload: Record<string, unknown>; queuedAt: string };

export type QueueStorage = { read: () => Promise<string | null>; write: (value: string) => Promise<void> };

const fileStorage = (): QueueStorage => {
  const file = new File(Paths.document, "offline-queue.json");
  return {
    read: async () => (file.exists ? file.text() : null),
    write: async (value) => {
      if (!file.exists) file.create();
      await file.write(value);
    },
  };
};

let counter = 0;

/**
 * Meals saved offline, kept on the device and sent when the connection is back. Sent oldest first; a meal the server
 * rejects (it would never succeed) is dropped, while a network or server error stops the run and keeps the rest.
 */
export function createOfflineQueue(storage: QueueStorage) {
  let items: QueuedMeal[] | null = null;
  let flushing = false;
  const listeners = new Set<() => void>();

  const load = async () => {
    if (items) return items;
    try {
      items = JSON.parse((await storage.read()) ?? "[]") as QueuedMeal[];
    } catch {
      items = [];
    }
    return items;
  };
  const save = async () => {
    listeners.forEach((l) => l());
    await storage.write(JSON.stringify(items ?? [])).catch(() => {});
  };

  return {
    async size() {
      return (await load()).length;
    },
    async add(payload: Record<string, unknown>) {
      (await load()).push({ id: `${Date.now()}-${counter++}`, payload, queuedAt: new Date().toISOString() });
      await save();
    },
    /** Sends what it can; returns how many meals were saved on the server. */
    async flush(send: (payload: Record<string, unknown>) => Promise<unknown>) {
      if (flushing) return 0;
      flushing = true;
      let sent = 0;
      try {
        const list = await load();
        while (list.length) {
          try {
            await send(list[0].payload);
            sent += 1;
          } catch (e) {
            const permanent = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429;
            if (!permanent) break;
          }
          list.shift();
          await save();
        }
      } finally {
        flushing = false;
      }
      return sent;
    },
    async clear() {
      items = [];
      await save();
    },
    /** Called whenever the queue changes (for the "waiting to sync" notice). */
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const offlineQueue = createOfflineQueue(fileStorage());
