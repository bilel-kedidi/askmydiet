import i18n, { t } from "@/i18n";
import type { Fast } from "@/api/types";

const pad = (n: number) => String(n).padStart(2, "0");

/** 3725 -> "1:02:05". Never negative. */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/**
 * The list endpoint can send Ruby's "2026-11-08 17:45:49 UTC" (or "... +0100"), which Hermes cannot parse; turn it into
 * ISO 8601 first, and keep at most milliseconds of the fraction.
 */
export const parseTime = (value: string): Date => {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?\s?(UTC|Z|[+-]\d{2}:?\d{2})?$/.exec(value.trim());
  if (!m) return new Date(value);
  const zone = !m[4] || m[4] === "UTC" ? "Z" : m[4].length === 5 ? `${m[4].slice(0, 3)}:${m[4].slice(3)}` : m[4];
  return new Date(`${m[1]}T${m[2]}${(m[3] ?? "").slice(0, 4)}${zone}`);
};

export const goalMs = (f: Fast) => parseTime(f.goal_at).getTime();
export const startMs = (f: Fast) => parseTime(f.started_at).getTime();

/** Seconds fasted so far and seconds to go, both from the device clock so the countdown ticks without the server. */
export function progressOf(f: Fast, now: number = Date.now()) {
  const elapsed = Math.max(0, Math.round((now - startMs(f)) / 1000));
  const total = f.target_hours * 3600;
  return { elapsed, remaining: Math.max(0, total - elapsed), fraction: Math.min(1, elapsed / total), reached: elapsed >= total };
}

/** "Today 18:00" / "Mon 08:00" in the app language. */
export function whenLabel(iso: string, now: Date = new Date()): string {
  const d = parseTime(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const time = d.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `${t("common.today")} ${time}`;
  return `${d.toLocaleDateString(i18n.language, { weekday: "short" })} ${time}`;
}

/** "16:8" for the preset windows, "30 h" for a custom one. */
export const protocolLabel = (key: string, hours: number) =>
  key === "custom" ? t("fasting.hours", { n: hours }) : key === "omad" ? "OMAD" : key.replace("_", ":");

const GOAL_NOTIFICATION = "fast-goal";
const FOLLOW_UP_NOTIFICATION = "fast-follow-up";
/** One gentle "still fasting?" nudge this long after the goal, in case the user forgot to end the fast. */
export const FOLLOW_UP_MS = 3 * 3600e3;
/** Past the goal by this much, ending "now" is probably not when the fast really ended, so the app asks. */
export const LATE_MS = 3600e3;

export type EndChoice = { key: "goal" | "meal" | "now"; at: Date };

/**
 * The end times to offer: the goal time when the fast is well past it, the time a meal was logged during it, and now.
 * A single choice means there is nothing to ask.
 */
export function endChoices(f: Fast, mealLoggedAt: string | null | undefined, now: number = Date.now()): EndChoice[] {
  const choices: EndChoice[] = [];
  if (now - goalMs(f) > LATE_MS) choices.push({ key: "goal", at: new Date(goalMs(f)) });
  const meal = mealLoggedAt ? parseTime(mealLoggedAt).getTime() : NaN;
  if (meal > startMs(f) && meal < now && Math.abs(meal - goalMs(f)) > 60_000) choices.push({ key: "meal", at: new Date(meal) });
  choices.push({ key: "now", at: new Date(now) });
  return choices;
}

/** A local notification for when the fast reaches its goal. Quietly does nothing where notifications aren't available. */
export async function scheduleGoalReminder(f: Fast): Promise<void> {
  try {
    const N = (await import("@/lib/notifications")).notifications();
    if (!N || goalMs(f) <= Date.now()) return;
    await N.cancelScheduledNotificationAsync(GOAL_NOTIFICATION);
    await N.scheduleNotificationAsync({
      identifier: GOAL_NOTIFICATION,
      content: { title: t("fasting.notifTitle"), body: t("fasting.notifBody", { goal: f.target_hours }) },
      trigger: { type: "date", date: new Date(goalMs(f)) } as never,
    });
    await N.cancelScheduledNotificationAsync(FOLLOW_UP_NOTIFICATION);
    await N.scheduleNotificationAsync({
      identifier: FOLLOW_UP_NOTIFICATION,
      content: { title: t("fasting.followTitle"), body: t("fasting.followBody", { goal: f.target_hours }) },
      trigger: { type: "date", date: new Date(goalMs(f) + FOLLOW_UP_MS) } as never,
    });
  } catch {
    // reminders are a nicety
  }
}

export async function cancelGoalReminder(): Promise<void> {
  try {
    const N = (await import("@/lib/notifications")).notifications();
    await N?.cancelScheduledNotificationAsync(GOAL_NOTIFICATION);
    await N?.cancelScheduledNotificationAsync(FOLLOW_UP_NOTIFICATION);
  } catch {
    // nothing scheduled
  }
}

/** Fasts longer than this get a health warning before they start (dizziness, electrolytes, medical conditions). */
export const LONG_FAST_HOURS = 24;
export const needsLongFastWarning = (hours: number | null | undefined) => (hours ?? 0) > LONG_FAST_HOURS;

/** The body's typical stages by hours fasted; the screen lists them and highlights the current one. */
export const STAGES = [
  { key: "fed", from: 0, to: 4 },
  { key: "sugar", from: 4, to: 8 },
  { key: "fat", from: 8, to: 12 },
  { key: "ketosis", from: 12, to: 16 },
  { key: "renewal", from: 16, to: null },
] as const;

export const stageIndex = (elapsedSeconds: number) => {
  const h = elapsedSeconds / 3600;
  return STAGES.findIndex((s) => h >= s.from && (s.to === null || h < s.to));
};

/** Picker groups and their colours (dark text sits on each). */
export const TIERS = [
  { key: "beginner", color: "#7FDDB0", plans: ["12_12", "14_10"] },
  { key: "regular", color: "#F6DE7A", plans: ["16_8", "18_6"] },
  { key: "expert", color: "#E8A646", plans: ["20_4", "omad"] },
  { key: "custom", color: "#8FB4F5", plans: ["custom"] },
] as const;

export const tierColor = (protocol: string) => TIERS.find((x) => (x.plans as readonly string[]).includes(protocol))?.color ?? TIERS[3].color;
