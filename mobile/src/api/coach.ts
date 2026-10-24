import { fetch as streamingFetch } from "expo/fetch";

import { API_URL } from "@/lib/config";
import { parseSSE } from "@/lib/sse";
import { ApiError, getToken } from "./client";
import type { CoachMessage, ToolEvent } from "./types";

export type CoachStreamHandlers = {
  onDelta: (text: string) => void;
  onTool: (event: ToolEvent) => void;
  signal?: AbortSignal;
};

/**
 * Sends a message and streams the coach's reply (SSE). Resolves with the saved assistant message.
 * Throws ApiError for HTTP-level problems (401, 422, 429) and for in-stream `error` events.
 */
export async function sendCoachMessage(text: string, { onDelta, onTool, signal }: CoachStreamHandlers): Promise<CoachMessage> {
  const res = await streamingFetch(`${API_URL}/api/v1/coach/conversation/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream", Authorization: `Bearer ${getToken() ?? ""}` },
    body: JSON.stringify({ message: text }),
    signal,
  }).catch(() => {
    throw new ApiError(0, "network_error", "Can't reach the server. Check your connection.");
  });

  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new ApiError(res.status, json?.error?.code ?? "unknown", json?.error?.message ?? "Something went wrong", json?.error?.details ?? null);
  }
  if (!res.body) throw new ApiError(0, "no_stream", "Streaming isn't supported on this device.");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done: CoachMessage | null = null;

  for (;;) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    buffer += decoder.decode(value, { stream: true });
    const parsed = parseSSE(buffer);
    buffer = parsed.rest;

    for (const { event, data } of parsed.events) {
      const d = data as Record<string, unknown>;
      if (event === "delta") onDelta(String(d.text ?? ""));
      else if (event === "tool") onTool(d as unknown as ToolEvent);
      else if (event === "done") done = d as unknown as CoachMessage;
      else if (event === "error") throw new ApiError(502, String(d.code ?? "coach_unavailable"), String(d.message ?? "The coach is unavailable."));
    }
  }

  if (!done) throw new ApiError(0, "stream_interrupted", "The reply was interrupted. Please try again.");
  return done;
}
