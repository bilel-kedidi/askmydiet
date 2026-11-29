import { t } from "@/i18n";
import { File } from "expo-file-system";

import { api, ApiError } from "./client";
import type { CoachMessage } from "./types";

/** Saves the message and starts the reply in the background; returns at once with a "streaming" placeholder. */
export function sendCoachMessage(text: string, conversationId?: string | null, photoUri?: string | null) {
  type Sent = { message: CoachMessage; reply: CoachMessage };
  if (photoUri) {
    const form = new FormData();
    if (text) form.append("message", text);
    if (conversationId) form.append("conversation_id", conversationId);
    // expo's fetch only accepts expo-file-system File objects as multipart file parts.
    form.append("photo", new File(photoUri) as unknown as Blob);
    return api.upload<Sent>("/coach/conversation/messages", form);
  }
  return api.post<Sent>("/coach/conversation/messages", conversationId ? { message: text, conversation_id: conversationId } : { message: text });
}

type PollOptions = {
  onUpdate: (message: CoachMessage) => void;
  signal?: AbortSignal;
  /** Wait between polls while the reply is changing. */
  intervalMs?: number;
  /** The wait grows up to this while nothing changes (the coach is thinking or running a tool). */
  maxIntervalMs?: number;
  /** Give up waiting after this long (the server fails stuck replies on its own after about 90 seconds). */
  timeoutMs?: number;
};

const MAX_CONSECUTIVE_ERRORS = 3;
export const RATE_LIMITED_WAIT_MS = 10_000;

/** Resolves after `ms`, or as soon as the signal aborts. */
export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done);
  });

/**
 * Polls a reply while it is being written, reporting each update (text so far, tool actions). Resolves with the final
 * message (status "complete" or "failed"). Brief network errors are tolerated, and "too many requests" means wait and
 * try again; a 401 or 404 is not tolerated.
 */
export async function pollCoachReply(id: string, { onUpdate, signal, intervalMs = 700, maxIntervalMs = 2_000, timeoutMs = 120_000 }: PollOptions): Promise<CoachMessage> {
  const started = Date.now();
  let errors = 0;
  let delay = intervalMs;
  let seen: string | null = null;

  for (;;) {
    if (signal?.aborted) throw new ApiError(0, "aborted", t("common.cancelled"));
    try {
      const message = await api.get<CoachMessage>(`/coach/messages/${id}`);
      errors = 0;
      onUpdate(message);
      if (message.status !== "streaming") return message;

      const progress = `${message.content.length}:${message.tool_events.length}`;
      delay = progress === seen ? Math.min(delay * 1.5, maxIntervalMs) : intervalMs;
      seen = progress;
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        // The reply is still being written on the server: not an error to show, just ask less often.
        delay = RATE_LIMITED_WAIT_MS;
      } else {
        const transient = e instanceof ApiError && (e.code === "network_error" || e.status >= 500);
        if (!transient || ++errors >= MAX_CONSECUTIVE_ERRORS) throw e;
        delay = intervalMs;
      }
    }

    if (Date.now() - started > timeoutMs) throw new ApiError(0, "timeout", t("common.coachTimeout"));
    await sleep(delay, signal);
  }
}
