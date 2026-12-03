import i18n, { t } from "@/i18n";

import { api, ApiError } from "./client";
import { RATE_LIMITED_WAIT_MS, sleep } from "./coach";

/** A slow AI call the server makes in a job (202), to be asked for until it is done. */
export type PendingAiRequest = { id: string; kind: string; status: "pending" };

type AiRequest<T> = {
  id: string;
  status: "pending" | "done" | "failed";
  result?: T;
  error?: { code: string; message: string; status: number; details?: Record<string, unknown> };
};

type Options = {
  signal?: AbortSignal;
  intervalMs?: number;
  maxIntervalMs?: number;
  /** The server gives up on a request after 5 minutes; a user won't wait even that long. */
  timeoutMs?: number;
};

const MAX_CONSECUTIVE_ERRORS = 3;

const isPending = (response: unknown): response is PendingAiRequest => (response as PendingAiRequest | undefined)?.status === "pending";

/**
 * The answer to a call sent with `background`. A server that doesn't know the option answers with the result itself;
 * otherwise the request is polled until done. A failure is thrown as the same ApiError the direct call would give.
 */
export async function backgroundResult<T>(response: T | PendingAiRequest, { signal, intervalMs = 1_000, maxIntervalMs = 3_000, timeoutMs = 150_000 }: Options = {}): Promise<T> {
  if (!isPending(response)) return response;

  const started = Date.now();
  let delay = intervalMs;
  let errors = 0;

  for (;;) {
    await sleep(delay, signal);
    if (signal?.aborted) throw new ApiError(0, "aborted", t("common.cancelled"));

    let request: AiRequest<T> | null = null;
    try {
      request = await api.get<AiRequest<T>>(`/ai_requests/${response.id}`);
      errors = 0;
      delay = Math.min(delay * 1.5, maxIntervalMs);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        delay = RATE_LIMITED_WAIT_MS;
      } else {
        const transient = e instanceof ApiError && (e.code === "network_error" || e.status >= 500);
        if (!transient || ++errors >= MAX_CONSECUTIVE_ERRORS) throw e;
      }
    }

    if (request?.status === "done") return request.result as T;
    if (request?.status === "failed") throw toError(request.error);
    if (Date.now() - started > timeoutMs) throw new ApiError(0, "timeout", t("apiErrors.ai_unavailable"));
  }
}

function toError(error: AiRequest<unknown>["error"]): ApiError {
  const code = error?.code ?? "unknown";
  const status = error?.status ?? 503;
  const message = i18n.t(`apiErrors.${code}`, { status, defaultValue: error?.message ?? t("apiErrors.unknown", { status }) });
  return new ApiError(status, code, message, (error?.details ?? null) as ApiError["details"]);
}
