import { clock, parseTime, progressOf, protocolLabel, whenLabel } from "@/lib/fasting";
import type { Fast } from "@/api/types";

const fast = (startedAt: number, hours: number): Fast => ({ id: "1", protocol: "16_8", target_hours: hours, started_at: new Date(startedAt).toISOString(), ended_at: null, goal_at: new Date(startedAt + hours * 3600e3).toISOString(), elapsed_seconds: 0, completed: false });

describe("fasting helpers", () => {
  it("formats a countdown clock and never goes negative", () => {
    expect(clock(3725)).toBe("1:02:05");
    expect(clock(-5)).toBe("0:00:00");
  });

  it("derives elapsed, remaining and progress from the start time", () => {
    const now = Date.UTC(2026, 10, 8, 12);
    const p = progressOf(fast(now - 4 * 3600e3, 16), now);
    expect(p).toMatchObject({ elapsed: 4 * 3600, remaining: 12 * 3600, fraction: 0.25, reached: false });
    expect(progressOf(fast(now - 20 * 3600e3, 16), now)).toMatchObject({ remaining: 0, fraction: 1, reached: true });
  });

  it("parses every timestamp shape the API can send", () => {
    const t = Date.UTC(2026, 10, 8, 17, 45, 49);
    for (const v of ["2026-11-08 17:45:49 UTC", "2026-11-08T17:45:49Z", "2026-11-08T17:45:49.123456Z", "2026-11-08 18:45:49 +0100", "2026-11-08T18:45:49+01:00"]) {
      expect(Math.floor(parseTime(v).getTime() / 1000) * 1000).toBe(t);
    }
    expect(whenLabel("garbage")).toBe("—");
  });

  it("names protocols", () => {
    expect(protocolLabel("16_8", 16)).toBe("16:8");
    expect(protocolLabel("omad", 23)).toBe("OMAD");
    expect(protocolLabel("custom", 30)).toBe("30 h");
  });
});

import { hoursLeft } from "@/widgets/snapshot";

describe("widget countdown", () => {
  it("shows hours and minutes left, rounded up, and null once the goal is reached", () => {
    const now = Date.UTC(2026, 10, 8, 12);
    expect(hoursLeft(now + (2 * 60 + 36) * 60000, now)).toBe("2:36");
    expect(hoursLeft(now + 30 * 1000, now)).toBe("0:01");
    expect(hoursLeft(now - 1000, now)).toBeNull();
  });
});

import { stageIndex, tierColor } from "@/lib/fasting";

describe("fasting stages", () => {
  it("maps hours fasted to the body's stage", () => {
    expect(stageIndex(0)).toBe(0);
    expect(stageIndex(5 * 3600)).toBe(1);
    expect(stageIndex(9 * 3600)).toBe(2);
    expect(stageIndex(13 * 3600)).toBe(3);
    expect(stageIndex(40 * 3600)).toBe(4);
  });

  it("colours a plan by its tier", () => {
    expect(tierColor("16_8")).toBe("#F6DE7A");
    expect(tierColor("unknown")).toBe("#8FB4F5");
  });
});

import { needsLongFastWarning } from "@/lib/fasting";

describe("long fast warning", () => {
  it("warns before fasts longer than 24 hours only", () => {
    expect(needsLongFastWarning(16)).toBe(false);
    expect(needsLongFastWarning(23)).toBe(false); // OMAD
    expect(needsLongFastWarning(24)).toBe(false);
    expect(needsLongFastWarning(36)).toBe(true);
    expect(needsLongFastWarning(null)).toBe(false);
  });
});
