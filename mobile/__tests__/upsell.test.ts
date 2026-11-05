import type { Dashboard, Subscription } from "@/api/types";
import { upsellMoment } from "@/lib/upsell";

const sub = { premium: false, upgrade_available: true } as Subscription;
const dash = (over: Partial<Dashboard> = {}, progress: number | null = null) =>
  ({ streak_milestone: null, wellbeing_mode: false, weight: { progress_pct: progress }, ...over }) as unknown as Dashboard;

describe("upsellMoment", () => {
  it("offers the streak badge first, then goal progress", () => {
    expect(upsellMoment(dash({ streak_milestone: 7 }, 55), sub, new Set())).toEqual({ key: "streak-7", kind: "streak", days: 7 });
    expect(upsellMoment(dash({ streak_milestone: 7 }, 55), sub, new Set(["streak-7"]))).toEqual({ key: "progress-50", kind: "progress", pct: 50 });
  });

  it("is quiet when nothing was reached or it was dismissed", () => {
    expect(upsellMoment(dash({}, 10), sub, new Set())).toBeNull();
    expect(upsellMoment(dash({}, 30), sub, new Set(["progress-25"]))).toBeNull();
  });

  it("never pitches premium users, users who cannot upgrade, or users in wellbeing mode", () => {
    const d = dash({ streak_milestone: 30 }, 80);
    expect(upsellMoment(d, { ...sub, premium: true }, new Set())).toBeNull();
    expect(upsellMoment(d, { ...sub, upgrade_available: false }, new Set())).toBeNull();
    expect(upsellMoment(dash({ streak_milestone: 30, wellbeing_mode: true }, 80), sub, new Set())).toBeNull();
    expect(upsellMoment(d, undefined, new Set())).toBeNull();
  });
});
