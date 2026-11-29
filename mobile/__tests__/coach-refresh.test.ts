import { QueryClient } from "@tanstack/react-query";

import { keysChangedByReply, refreshAfterCoachReply } from "@/api/coachRefresh";
import type { CoachMessage } from "@/api/types";

jest.mock("expo-file-system", () => ({ File: class {} }));
jest.mock("@/lib/offlineQueue", () => ({ offlineQueue: {} })); // the real one opens a file on the device

// Jest runs in Node; the app's type check doesn't include Node's types.
declare const require: (name: string) => any;
declare const __dirname: string;
const { readFileSync } = require("fs");
const { join } = require("path");

const reply = (tools: string[] = [], over: Partial<CoachMessage> = {}): CoachMessage => ({
  id: "r1", role: "assistant", kind: "chat", status: "complete", error_code: null, content: "ok",
  tool_events: tools.map((name) => ({ name, summary: name })), created_at: "2026-10-25T10:00:00Z", proposals: [], recipes: [], ...over,
});
const changed = (...args: Parameters<typeof reply>) => keysChangedByReply(reply(...args))?.map((key) => key.join("/")).sort() ?? null;

describe("keysChangedByReply", () => {
  it("reloads only the chat and the usage meter when no tool ran", () => {
    expect(changed()).toEqual(["coach", "subscription"]);
  });

  const day = ["challenges", "dashboard", "day_summaries", "energy_balance", "plan", "weekly"];
  it.each([
    ["log_meal", ["meal_logs", "saved_foods", "fasts", ...day]],
    ["log_workout", ["workout_logs", ...day]],
    ["log_weight", ["weigh_ins", "profile", "activity_suggestion", ...day]],
    ["log_water", ["water_logs", ...day]],
    ["remember_food", ["saved_foods"]],
    ["forget_food", ["saved_foods", "meal_logs"]],
    ["save_recipe", ["recipes"]],
    ["set_reminder", ["reminders"]],
    ["propose_plan_change", []],
  ])("after %s reloads what it changed", (tool, extra) => {
    expect(changed([tool])).toEqual(["coach", "subscription", ...extra].sort());
  });

  it("combines several tools without reloading anything twice", () => {
    const keys = changed(["log_meal", "log_water", "log_meal"])!;
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(["meal_logs", "water_logs", "dashboard"]));
  });

  it("reloads everything when it can't be sure what changed", () => {
    expect(keysChangedByReply(null)).toBeNull(); // gave up, cancelled or lost the connection
    expect(changed(["log_water"], { status: "failed" })).toBeNull();
    expect(changed([], { kind: "safety" })).toBeNull(); // wellbeing mode turned on without a tool
    expect(changed(["flag_wellbeing_concern"])).toBeNull();
    expect(changed(["log_water", "a_tool_from_a_newer_server"])).toBeNull();
    expect(changed(["toString"])).toBeNull();
  });

  // The two read-only tools send no event. Anything else new on the server should be mapped here on purpose.
  it("knows every tool the server defines", () => {
    const ruby = readFileSync(join(__dirname, "../../app/services/coach/tools.rb"), "utf8");
    const definitions = ruby.slice(ruby.indexOf("DEFINITIONS = ["), ruby.indexOf("].freeze\n\n    Result"));
    const names = [...definitions.matchAll(/^ {8}name: "(\w+)"/gm)].map((m: RegExpMatchArray) => m[1]);
    expect(names).toHaveLength(12);

    const refreshesEverything = names.filter((name: string) => changed([name]) === null);
    expect(refreshesEverything.sort()).toEqual(["flag_wellbeing_concern", "get_today_summary", "get_week_summary"]);
  });
});

describe("refreshAfterCoachReply", () => {
  const client = () => {
    const qc = new QueryClient();
    for (const key of [["coach", "chat", "current"], ["dashboard", "today"], ["water_logs", "2026-10-25"], ["recipes"]]) qc.setQueryData(key, {});
    return qc;
  };
  const stale = (qc: QueryClient) => qc.getQueryCache().getAll().filter((q) => q.state.isInvalidated).map((q) => q.queryKey[0]).sort();

  it("marks only the affected queries as out of date", async () => {
    const qc = client();
    await refreshAfterCoachReply(qc, reply(["log_water"]));
    expect(stale(qc)).toEqual(["coach", "dashboard", "water_logs"]);
    qc.clear();
  });

  it("marks every query when the reply failed", async () => {
    const qc = client();
    await refreshAfterCoachReply(qc, reply([], { status: "failed" }));
    expect(stale(qc)).toEqual(["coach", "dashboard", "recipes", "water_logs"]);
    qc.clear();
  });
});
