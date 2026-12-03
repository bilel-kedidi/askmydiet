import i18n, { t } from "@/i18n";
import { API_URL } from "@/lib/config";

export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: FieldErrors | null = null,
  ) {
    super(message);
  }

  /** True when a rate limit was hit and moving to a higher plan would lift it. */
  get upgradeRequired(): boolean {
    return this.code === "rate_limited" && (this.details as unknown as { upgrade?: boolean } | null)?.upgrade === true;
  }

  /** Why a rate limit was hit ("burst", "daily_messages", "daily_estimates", "daily_budget"), and when it lifts. */
  get limit(): { reason: string; retryAfter?: number; upgrade: boolean } | null {
    if (this.code !== "rate_limited") return null;
    const d = this.details as unknown as { reason?: string; retry_after?: number; upgrade?: boolean } | null;
    return { reason: d?.reason ?? "daily_messages", retryAfter: d?.retry_after, upgrade: d?.upgrade === true };
  }

  /** "Calories must be ≥ 0" style message for a field, if the API reported one. */
  fieldError(field: string): string | undefined {
    const messages = this.details?.[field];
    return messages?.length ? `${t(`fields.${field}`, { defaultValue: humanize(field) })} ${messages[0]}` : undefined;
  }
}

const humanize = (s: string) => {
  const t = s.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

let token: string | null = null;

export const getToken = () => token;
let onUnauthorized: (() => void) | null = null;

export function configureClient(opts: { token?: string | null; onUnauthorized?: (() => void) | null }) {
  if (opts.token !== undefined) token = opts.token;
  if (opts.onUnauthorized !== undefined) onUnauthorized = opts.onUnauthorized;
}

type Options = { body?: unknown; form?: FormData; query?: Record<string, string | number | undefined>; auth?: boolean };

export async function request<T>(method: string, path: string, { body, form, query, auth = true }: Options = {}): Promise<T> {
  const qs = query
    ? "?" +
      Object.entries(query)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}${qs}`, {
      method,
      headers: {
        Accept: "application/json",
        "Accept-Language": i18n.language,
        // For multipart, fetch must set the Content-Type itself (with the boundary).
        ...(body !== undefined && !form ? { "Content-Type": "application/json" } : {}),
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch (e) {
    if (__DEV__) console.warn(`Network error on ${method} ${path}:`, e);
    throw new ApiError(0, "network_error", t("apiErrors.network_error"));
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // A proxy's own error page (nginx: 429, 502, 504) is HTML. Keep the status so callers can react to it.
    if (res.ok) throw new ApiError(res.status, "unknown", t("apiErrors.unknown", { status: res.status }));
  }

  if (!res.ok) {
    if (res.status === 401 && auth && token) onUnauthorized?.();
    const err = json?.error;
    const code = err?.code ?? "unknown";
    throw new ApiError(res.status, code, t(`apiErrors.${code}`, { status: res.status, defaultValue: err?.message ?? t("apiErrors.unknown", { status: res.status }) }), err?.details ?? null);
  }
  return json as T;
}

export const api = {
  get: <T>(path: string, query?: Options["query"]) => request<T>("GET", path, { query }),
  post: <T>(path: string, body?: unknown, auth = true) => request<T>("POST", path, { body: body ?? {}, auth }),
  patch: <T>(path: string, body: unknown, auth = true) => request<T>("PATCH", path, { body, auth }),
  delete: <T = void>(path: string) => request<T>("DELETE", path),
  upload: <T>(path: string, form: FormData) => request<T>("POST", path, { form }),
};
