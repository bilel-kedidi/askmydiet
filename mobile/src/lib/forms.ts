import { ApiError } from "@/api/client";
import { t } from "@/i18n";

/** Parses a user-typed number ("82,5" or "82.5"); empty → undefined; garbage → NaN. */
export function parseNumber(s: string): number | undefined {
  const t = s.trim().replace(",", ".");
  return t === "" ? undefined : Number(t);
}

export const numStr = (n: number | null | undefined) => (n == null ? "" : String(n));

/** The API's message, or a generic one followed by the error's code when it has one (a Google sign-in "10", say). */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  const code = (e as { code?: unknown } | null | undefined)?.code;
  const generic = t("common.somethingWrong");
  return typeof code === "string" || typeof code === "number" ? `${generic} (${code})` : generic;
}

export function fieldErrors(e: unknown): Record<string, string | undefined> {
  if (!(e instanceof ApiError) || !e.details) return {};
  return Object.fromEntries(Object.keys(e.details).map((k) => [k, e.fieldError(k)]));
}
