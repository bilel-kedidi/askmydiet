import { ApiError } from "@/api/client";
import { t } from "@/i18n";

/** Parses a user-typed number ("82,5" or "82.5"); empty → undefined; garbage → NaN. */
export function parseNumber(s: string): number | undefined {
  const t = s.trim().replace(",", ".");
  return t === "" ? undefined : Number(t);
}

export const numStr = (n: number | null | undefined) => (n == null ? "" : String(n));

export function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : t("common.somethingWrong");
}

export function fieldErrors(e: unknown): Record<string, string | undefined> {
  if (!(e instanceof ApiError) || !e.details) return {};
  return Object.fromEntries(Object.keys(e.details).map((k) => [k, e.fieldError(k)]));
}
