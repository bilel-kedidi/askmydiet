import type { Subscription } from "@/api/types";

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
export const leftToday = (m: Meter) => (m.reached ? "Daily limit reached" : `${m.left} of ${m.limit} left today`);

export const FEATURES: { title: string; free: string; premium: (s: Subscription["premium_limits"]) => string }[] = [
  { title: "Logging, plan, water, weight, reminders", free: "Included", premium: () => "Included" },
  { title: "AI coach messages", free: "", premium: (l) => `Up to ${l.coach_messages_per_day} a day` },
  { title: "Photo and text calorie estimates", free: "", premium: (l) => `Up to ${l.estimates_per_day} a day` },
  { title: "Personalised coach check-ins", free: "Simple reminders", premium: (l) => (l.ai_checkins ? "Written for you" : "Simple reminders") },
  { title: "Ads", free: "Some ads", premium: () => "No ads" },
  { title: "Safety support (crisis help, safe calorie limits)", free: "Included", premium: () => "Included" },
];
