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
  intervalMs?: number;
  /** Give up waiting after this long (the server fails stuck replies on its own after about 90 seconds). */
  timeoutMs?: number;
};

const MAX_CONSECUTIVE_ERRORS = 3;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Polls a reply while it is being written, reporting each update (text so far, tool actions). Resolves with the final
 * message (status "complete" or "failed"). Brief network errors are tolerated; a 401 or 404 is not.
 */
export async function pollCoachReply(id: string, { onUpdate, signal, intervalMs = 300, timeoutMs = 120_000 }: PollOptions): Promise<CoachMessage> {
  const started = Date.now();
  let errors = 0;

  for (;;) {
    if (signal?.aborted) throw new ApiError(0, "aborted", t("common.cancelled"));
    try {
      const message = await api.get<CoachMessage>(`/coach/messages/${id}`);
      errors = 0;
      onUpdate(message);
      if (message.status !== "streaming") return message;
    } catch (e) {
      const transient = e instanceof ApiError && (e.code === "network_error" || e.status >= 500);
      if (!transient || ++errors >= MAX_CONSECUTIVE_ERRORS) throw e;
    }

    if (Date.now() - started > timeoutMs) throw new ApiError(0, "timeout", t("common.coachTimeout"));
    await sleep(intervalMs);
  }
}
