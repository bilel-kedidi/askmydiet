import type { Subscription } from "@/api/types";
import { t } from "@/i18n";

export type Meter = { used: number; limit: number; left: number; reached: boolean };

export function meter(used: number, limit: number): Meter {
  return { used, limit, left: Math.max(0, limit - used), reached: used >= limit };
}

export function coachMeter(s: Subscription): Meter {
  return meter(s.usage.coach_messages_today, s.limits.coach_messages_per_day);
}

export function estimateMeter(s: Subscription): Meter {
  return meter(s.usage.estimates_today, s.limits.estimates_per_day);
}

/** "3 of 5 left today" style text. */
export const leftToday = (m: Meter) => (m.reached ? t("lib.limitReached") : t("lib.left", { left: m.left, limit: m.limit }));

/** One row per feature of the paywall comparison, already worded for the current language. */
export function featureRows(s: Subscription): { title: string; free: string; premium: string }[] {
  const l = s.premium_limits;
  return [
    { title: t("lib.features.basics"), free: t("lib.included"), premium: t("lib.included") },
    { title: t("lib.features.coach"), free: t("lib.perDay", { n: s.limits.coach_messages_per_day }), premium: t("lib.upTo", { n: l.coach_messages_per_day }) },
    { title: t("lib.features.estimates"), free: t("lib.perDay", { n: s.limits.estimates_per_day }), premium: t("lib.upTo", { n: l.estimates_per_day }) },
    { title: t("lib.features.checkins"), free: t("lib.simpleReminders"), premium: l.ai_checkins ? t("lib.writtenForYou") : t("lib.simpleReminders") },
    // The "Ads" row comes back when an ad network is connected (see src/ui/AdSlot.tsx).
    { title: t("lib.features.safety"), free: t("lib.included"), premium: t("lib.included") },
  ];
}
