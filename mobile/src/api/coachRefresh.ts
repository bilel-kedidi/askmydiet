import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { derived, keys } from "./hooks";
import type { CoachMessage } from "./types";

// Every reply changes the chat and its history, and counts against today's coach limit.
const ALWAYS: QueryKey[] = [keys.coach, keys.subscription];

// What each coach tool changes on the server (app/services/coach/tools.rb). A tool that is not listed here refreshes
// everything: that covers wellbeing mode, which changes many screens, and tools added to the server after this build.
const CHANGED_BY: Record<string, QueryKey[]> = {
  // A meal also counts a remembered food down, and the fasting screen says when one was eaten during a fast.
  log_meal: [keys.meals, keys.savedFoods, keys.fasts, ...derived],
  log_workout: [keys.workouts, ...derived],
  // The latest weight also sets the water target and the calories in an activity-level suggestion.
  log_weight: [keys.weighIns, keys.profile, keys.activitySuggestion, ...derived],
  log_water: [keys.water, ...derived],
  remember_food: [keys.savedFoods],
  forget_food: [keys.savedFoods, keys.meals], // meals lose their link to the forgotten food
  save_recipe: [keys.recipes],
  set_reminder: [keys.reminders],
  propose_plan_change: [], // nothing changes until the user accepts it (useDecideProposal refreshes then)
};

/** The data to reload after a reply, or null for everything. */
export function keysChangedByReply(reply: CoachMessage | null): QueryKey[] | null {
  // No final answer, or a failed one: a tool may have saved something before it stopped.
  if (!reply || reply.status !== "complete") return null;
  // A safety reply means wellbeing mode, which a message can switch on without any tool.
  if (reply.kind === "safety") return null;

  const changed = new Set<QueryKey>(ALWAYS);
  for (const { name } of reply.tool_events) {
    if (!Object.prototype.hasOwnProperty.call(CHANGED_BY, name)) return null;
    CHANGED_BY[name].forEach((key) => changed.add(key));
  }
  return [...changed];
}

/** Reloads what the reply may have changed; resolves once the screens in use have their new data. */
export async function refreshAfterCoachReply(qc: QueryClient, reply: CoachMessage | null): Promise<void> {
  const changed = keysChangedByReply(reply);
  if (!changed) return qc.invalidateQueries();
  await Promise.all(changed.map((queryKey) => qc.invalidateQueries({ queryKey })));
}
