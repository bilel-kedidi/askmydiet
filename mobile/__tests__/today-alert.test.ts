import type { Dashboard } from "@/api/types";
import { pickAlert } from "@/lib/todayAlert";

const base = { low_intake_yesterday: false, weekly_budget: null, streak_days: 3, streak_milestone: null } as unknown as Dashboard;

describe("Today shows one alert at a time", () => {
  it("puts eating too little first", () => {
    expect(pickAlert({ ...base, low_intake_yesterday: true, weekly_budget: { status: "week_over" } } as Dashboard, true, true)).toBe("lowIntake");
  });

  it("then a week over budget, an activity suggestion, a streak badge reached today, and Premium last", () => {
    expect(pickAlert({ ...base, weekly_budget: { status: "today_over" } } as Dashboard, true, true)).toBe("budget");
    expect(pickAlert({ ...base, weekly_budget: { status: "on_track" } } as Dashboard, true, true)).toBe("activity");
    expect(pickAlert({ ...base, streak_days: 7, streak_milestone: 7 } as Dashboard, true, false)).toBe("milestone");
    expect(pickAlert({ ...base, streak_days: 9, streak_milestone: 7 } as Dashboard, true, false)).toBe("upsell");
  });

  it("shows none on past days", () => {
    expect(pickAlert({ ...base, low_intake_yesterday: true } as Dashboard, false, false)).toBeNull();
  });
});
