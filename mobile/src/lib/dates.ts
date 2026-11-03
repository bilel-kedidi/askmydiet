import i18n, { t } from "@/i18n";

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD (the API works in the user's local dates). */
export function toISODate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toISODate(new Date(y, m - 1, d + days));
}

/** The Monday of the week that contains `iso`. */
export function startOfWeek(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const wday = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  return addDays(iso, -((wday + 6) % 7));
}

export function formatDay(iso: string, today: string = toISODate()): string {
  if (iso === today) return t("common.today");
  if (iso === addDays(today, -1)) return t("common.yesterday");
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(i18n.language, { weekday: "short", day: "numeric", month: "short" });
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Short weekday name in the app language; `wday` follows Ruby/JS (0 = Sunday). */
export function weekdayShort(wday: number): string {
  return new Date(2024, 0, 7 + wday).toLocaleDateString(i18n.language, { weekday: "short" });
}

/** "Monday, November 2" in the app language. */
export function formatLongDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(i18n.language, { weekday: "long", month: "long", day: "numeric" });
}
