import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";

import { ApiError, api } from "./client";
import { offlineQueue } from "@/lib/offlineQueue";
import { uploadProgressPhoto, uploadRecipePhoto } from "./meals";
import type {
  ActivitySuggestion, CoachChat, HealthStatus, StepSummary, DaySummaries, ChallengeBoard, ChallengeKey,
  CalorieSuggestion, CoachConversation, CurrentFast, Fast, CoachLink, Dashboard, EnergyDay, GoalPreview, GoalPreviewParams, MealLog, PlanEntry, ProgressPhoto, PlanChangeProposal, PromoResponse, PlanItem, Profile, MealType, Recipe, RecipePreferences, RecipePreferencesResponse, Reminder, SavedFood, Subscription, User, WaterLog, WaistMeasurement, WeeklySummary, WeighIn, WorkoutLog,
} from "./types";
import { addDays, toISODate } from "@/lib/dates";

type Collection<T> = { data: T[] };

export const keys = {
  profile: ["profile"] as const,
  dashboard: ["dashboard"] as const,
  weekly: ["weekly"] as const,
  days: ["day_summaries"] as const,
  plan: (date: string) => ["plan", date] as const,
  planItems: ["plan_items"] as const,
  meals: ["meal_logs"] as const,
  workouts: ["workout_logs"] as const,
  weighIns: ["weigh_ins"] as const,
  waist: ["waist_measurements"] as const,
  fasts: ["fasts"] as const,
  energy: ["energy_balance"] as const,
  coachLink: ["coach_link"] as const,
  reminders: ["reminders"] as const,
  water: ["water_logs"] as const,
  coach: ["coach"] as const,
  coachChats: ["coach", "chats"] as const,
  recipes: ["recipes"] as const,
  recipePrefs: ["recipe_preferences"] as const,
  savedFoods: ["saved_foods"] as const,
  progressPhotos: ["progress_photos"] as const,
  subscription: ["subscription"] as const,
  promo: ["promo"] as const,
  health: ["health"] as const,
  steps: ["steps"] as const,
  challenges: ["challenges"] as const,
  activitySuggestion: ["activity_suggestion"] as const,
};

// Anything that changes tracked data also changes the dashboard, weekly summary and day plan.
export const derived: QueryKey[] = [keys.dashboard, keys.weekly, keys.days, ["plan"], keys.energy, keys.challenges];

function useInvalidating<TVars, TData>(fn: (v: TVars) => Promise<TData>, ...affected: QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all([...affected, ...derived].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}

export const useProfile = (enabled = true) => useQuery({ queryKey: keys.profile, queryFn: () => api.get<Profile>("/profile"), enabled });

export const useUpdateProfile = () =>
  useInvalidating((profile: Partial<Profile>) => api.patch<Profile>("/profile", { profile }), keys.profile, keys.steps);

export const useUpdateAccount = () =>
  useInvalidating((user: Partial<Pick<User, "name" | "time_zone" | "unit_system" | "locale" | "coach_checkins_enabled">>) => api.patch<User>("/account", { user }));

export const useCalorieSuggestion = () =>
  useMutation({
    mutationFn: (weeklyLossKg?: number) =>
      api.post<CalorieSuggestion>("/profile/calorie_suggestion", { weekly_loss_kg: weeklyLossKg }),
  });

/** Today, or another day (YYYY-MM-DD). */
export const useDashboard = (date?: string) =>
  useQuery({ queryKey: [...keys.dashboard, date ?? "today"], queryFn: () => api.get<Dashboard>("/dashboard", { date }) });

/** The Monday to Sunday week that contains `weekOf` (default: this week). */
export const useWeeklySummary = (weekOf?: string) =>
  useQuery({ queryKey: [...keys.weekly, weekOf ?? "this"], queryFn: () => api.get<WeeklySummary>("/summaries/weekly", { week_of: weekOf }) });

/** Calories eaten per day from `from` to `to` (both included), with what is needed to colour the days. */
export const useDays = (from: string, to: string, enabled = true) =>
  useQuery({ queryKey: [...keys.days, from, to], queryFn: () => api.get<DaySummaries>("/summaries/days", { from, to }), enabled, placeholderData: keepPreviousData });

export const usePlan = (date: string) =>
  useQuery({ queryKey: keys.plan(date), queryFn: () => api.get<{ date: string; data: PlanEntry[] }>("/plan", { date }) });

export const usePlanItems = () =>
  useQuery({ queryKey: keys.planItems, queryFn: () => api.get<Collection<PlanItem>>("/plan_items") });

export const useCreatePlanItem = () =>
  useInvalidating((plan_item: Partial<PlanItem>) => api.post<PlanItem>("/plan_items", { plan_item }), keys.planItems);

export const useUpdatePlanItem = () =>
  useInvalidating(
    ({ id, ...plan_item }: Partial<PlanItem> & { id: string }) => api.patch<PlanItem>(`/plan_items/${id}`, { plan_item }),
    keys.planItems,
  );

export const useDeletePlanItem = () =>
  useInvalidating((id: string) => api.delete(`/plan_items/${id}`), keys.planItems);

const recent = (days: number) => ({ from: addDays(toISODate(), -days), to: toISODate() });

export const useMeals = (days = 7) =>
  useQuery({ queryKey: [...keys.meals, days], queryFn: () => api.get<Collection<MealLog>>("/meal_logs", recent(days)) });

/** Meals eaten on one day (local date). */
export const useMealsOn = (date: string) =>
  useQuery({ queryKey: [...keys.meals, "on", date], queryFn: () => api.get<Collection<MealLog>>("/meal_logs", { from: date, to: date }) });

/** Saves a meal; with no connection it is kept on the device and sent later (see OfflineSync), and the result is null. */
export const useCreateMeal = () =>
  useInvalidating(async (meal_log: Partial<MealLog> & { photo_signed_id?: string | null }) => {
    try {
      return await api.post<MealLog>("/meal_logs", { meal_log });
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 0)) throw e;
      await offlineQueue.add(meal_log);
      return null;
    }
  }, keys.meals, keys.savedFoods);

// A meal from My foods counts against its batch, so editing or deleting it changes the portions left.
export const useUpdateMeal = () =>
  useInvalidating(({ id, ...meal_log }: Partial<MealLog> & { id: string }) => api.patch<MealLog>(`/meal_logs/${id}`, { meal_log }), keys.meals, keys.savedFoods);

export const useDeleteMeal = () => useInvalidating((id: string) => api.delete(`/meal_logs/${id}`), keys.meals, keys.savedFoods);

export const useWorkouts = (days = 14) =>
  useQuery({ queryKey: [...keys.workouts, days], queryFn: () => api.get<Collection<WorkoutLog>>("/workout_logs", recent(days)) });

export const useCreateWorkout = () =>
  useInvalidating((workout_log: Partial<WorkoutLog>) => api.post<WorkoutLog>("/workout_logs", { workout_log }), keys.workouts);

export const useDeleteWorkout = () => useInvalidating((id: string) => api.delete(`/workout_logs/${id}`), keys.workouts);

export const useWeighIns = (days = 120) =>
  useQuery({ queryKey: [...keys.weighIns, days], queryFn: () => api.get<Collection<WeighIn>>("/weigh_ins", recent(days)) });

export const useCreateWeighIn = () =>
  useInvalidating((weigh_in: Partial<WeighIn>) => api.post<WeighIn>("/weigh_ins", { weigh_in }), keys.weighIns, keys.profile);

export const useDeleteWeighIn = () => useInvalidating((id: string) => api.delete(`/weigh_ins/${id}`), keys.weighIns);

export const useWaist = (days = 120) =>
  useQuery({ queryKey: [...keys.waist, days], queryFn: () => api.get<Collection<WaistMeasurement>>("/waist_measurements", recent(days)) });

/** Measuring again on the same day replaces the earlier figure. */
export const useSaveWaist = () =>
  useInvalidating((waist_cm: number) => api.post<WaistMeasurement>("/waist_measurements", { waist_measurement: { waist_cm } }), keys.waist);

export const useDeleteWaist = () => useInvalidating((id: string) => api.delete(`/waist_measurements/${id}`), keys.waist);

/** The running fast (or null) and the protocols this plan can start. */
export const useCurrentFast = () => useQuery({ queryKey: [...keys.fasts, "current"], queryFn: () => api.get<CurrentFast>("/fasts/current") });

export const useFasts = () => useQuery({ queryKey: [...keys.fasts, "history"], queryFn: () => api.get<Collection<Fast>>("/fasts", { from: addDays(toISODate(), -60) }) });

export const useStartFast = () =>
  useInvalidating((fast: { protocol: string; target_hours?: number }) => api.post<Fast>("/fasts", { fast }), keys.fasts);

/** `endedAt` (ISO) is when the user really stopped, for a fast they forgot to end. */
export const useEndFast = () => useInvalidating((endedAt?: string) => api.post<Fast>("/fasts/end", endedAt ? { ended_at: endedAt } : undefined), keys.fasts);

export const useDeleteFast = () => useInvalidating((id: string) => api.delete(`/fasts/${id}`), keys.fasts);

/** Eaten vs burned for the last `days` days, oldest first. */
export const useEnergyBalance = (days = 14) =>
  useQuery({ queryKey: [...keys.energy, days], queryFn: () => api.get<Collection<EnergyDay>>("/energy_balance", recent(days - 1)) });

export const useCoachLink = () => useQuery({ queryKey: keys.coachLink, queryFn: () => api.get<CoachLink>("/coach_link") });

/** Who an invitation comes from, before the user agrees to it. */
export const useInvitePreview = (token: string | null) =>
  useQuery({
    queryKey: ["coach_invite", token],
    queryFn: () => api.get<{ nutritionist: { name: string } }>(`/coach_invites/${token}`),
    enabled: !!token,
    retry: false,
  });

// Joining or leaving changes the plan (sponsored Premium), so refresh it too.
export const useJoinCoach = () => useInvalidating((token: string) => api.post<CoachLink>("/coach_link", { token }), keys.coachLink, keys.subscription);

export const useLeaveCoach = () => useInvalidating(() => api.delete("/coach_link"), keys.coachLink, keys.subscription);

export const useReminders = () =>
  useQuery({ queryKey: keys.reminders, queryFn: () => api.get<Collection<Reminder>>("/reminders") });

export const useCreateReminder = () =>
  useInvalidating((reminder: Partial<Reminder>) => api.post<Reminder>("/reminders", { reminder }), keys.reminders);

/** Lunch and dinner photo reminders, created once after onboarding (the API ignores it if meal reminders already exist). */
export const createDefaultReminders = () => api.post<Collection<Reminder>>("/reminders/defaults");

export const useUpdateReminder = () =>
  useInvalidating(
    ({ id, ...reminder }: Partial<Reminder> & { id: string }) => api.patch<Reminder>(`/reminders/${id}`, { reminder }),
    keys.reminders,
  );

export const useDeleteReminder = () => useInvalidating((id: string) => api.delete(`/reminders/${id}`), keys.reminders);

/** A chat's messages: the one with `id`, or the current chat when no id is given. */
export const useCoachConversation = (id?: string | null) =>
  useQuery({
    queryKey: [...keys.coach, "chat", id ?? "current"],
    queryFn: () => api.get<CoachConversation>(id ? `/coach/conversation?conversation_id=${id}` : "/coach/conversation"),
  });

/** Past chats, newest first. Only loaded while the history list is open. */
export const useCoachChats = (enabled: boolean) =>
  useQuery({ queryKey: keys.coachChats, queryFn: () => api.get<Collection<CoachChat>>("/coach/conversations"), enabled });

/** Starts an empty chat that becomes the current one; resolves with it. */
export const useNewCoachChat = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<CoachConversation>("/coach/conversations"),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.coach }),
  });
};

export const useDeleteCoachChat = () => useInvalidating((id: string) => api.delete(`/coach/conversations/${id}`), keys.coach);

export const useDeleteCoachHistory = () => useInvalidating(() => api.delete("/coach/conversation"), keys.coach);

// Accepting a proposal can change the plan or calorie target, so refresh those too.
export const useDecideProposal = () =>
  useInvalidating(
    ({ id, decision }: { id: string; decision: "accept" | "reject" }) =>
      api.post<PlanChangeProposal>(`/coach/proposals/${id}/${decision}`),
    keys.coach,
    keys.planItems,
    keys.profile,
  );

export const useRecipes = () => useQuery({ queryKey: keys.recipes, queryFn: () => api.get<Collection<Recipe>>("/recipes") });

// Recipes also appear as cards inside the chat, so the chat is refreshed too.
// Recipe catalog (behind the server's recipe_catalog flag): the user's food rules, and recipes generated from them.
export const useRecipeCatalogEnabled = () => useSubscription().data?.features.recipe_catalog === true;
export const useRecipePreferences = (enabled = true) =>
  useQuery({ queryKey: keys.recipePrefs, queryFn: () => api.get<RecipePreferencesResponse>("/recipe_preferences"), enabled });
export const useSaveRecipePreferences = () =>
  useInvalidating((p: RecipePreferences) => api.patch<RecipePreferencesResponse>("/recipe_preferences", p), keys.recipePrefs);
export const useCatalogRecipes = (enabled = true) =>
  useQuery({ queryKey: [...keys.recipes, "catalog"], queryFn: () => api.get<Collection<Recipe>>("/recipes", { source: "catalog" }), enabled });
export const useGenerateRecipes = () =>
  useInvalidating((v: { meal_type?: MealType } | void) => api.post<{ data: Recipe[]; dropped: number }>("/recipe_catalog", v ? { meal_type: v.meal_type } : {}), keys.recipes, keys.subscription);

export const useUploadRecipePhoto = () => useInvalidating((v: { id: string; photoUri: string }) => uploadRecipePhoto(v), keys.recipes);
export const useDeleteRecipePhoto = () => useInvalidating((id: string) => api.delete(`/recipes/${id}/photo`), keys.recipes);

export const useDeleteRecipe = () => useInvalidating((id: string) => api.delete(`/recipes/${id}`), keys.recipes, keys.coach);

export const useSavedFoods = () => useQuery({ queryKey: keys.savedFoods, queryFn: () => api.get<Collection<SavedFood>>("/saved_foods") });

export const useCreateSavedFood = () =>
  useInvalidating((saved_food: Omit<SavedFood, "id" | "portions_left" | "expires_on"> & Partial<Pick<SavedFood, "portions_left" | "expires_on">>) => api.post<SavedFood>("/saved_foods", { saved_food }), keys.savedFoods);

export const useDeleteSavedFood = () => useInvalidating((id: string) => api.delete(`/saved_foods/${id}`), keys.savedFoods);

export const useProgressPhotos = () => useQuery({ queryKey: keys.progressPhotos, queryFn: () => api.get<Collection<ProgressPhoto>>("/progress_photos") });

export const useUploadProgressPhoto = () =>
  useInvalidating((v: { photoUri: string; takenOn?: string; note?: string }) => uploadProgressPhoto(v), keys.progressPhotos);

export const useDeleteProgressPhoto = () => useInvalidating((id: string) => api.delete(`/progress_photos/${id}`), keys.progressPhotos);

export const useWaterOn = (date: string = toISODate()) =>
  useQuery({
    queryKey: [...keys.water, date],
    queryFn: () => api.get<Collection<WaterLog>>("/water_logs", { from: date, to: date }),
  });

export const useAddWater = () =>
  useInvalidating(({ amount_ml, logged_on }: { amount_ml: number; logged_on?: string }) => api.post<WaterLog>("/water_logs", { water_log: { amount_ml, logged_on } }), keys.water);

export const useDeleteWater = () => useInvalidating((id: string) => api.delete(`/water_logs/${id}`), keys.water);

export const useGoalPreview = (params: GoalPreviewParams | null) =>
  useQuery({
    queryKey: ["goal_preview", params],
    queryFn: () => api.post<GoalPreview>("/profile/goal_preview", params),
    enabled: params !== null,
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useSubscription = () => useQuery({ queryKey: keys.subscription, queryFn: () => api.get<Subscription>("/subscription") });

export const usePromo = () => useQuery({ queryKey: keys.promo, queryFn: () => api.get<PromoResponse>("/promo"), staleTime: 60_000 });

export const useSteps = () => useQuery({ queryKey: keys.steps, queryFn: () => api.get<StepSummary>("/steps") });

export const useChallenges = () => useQuery({ queryKey: keys.challenges, queryFn: () => api.get<ChallengeBoard>("/challenges") });

export const useStartChallenge = () => useInvalidating((key: ChallengeKey) => api.post<ChallengeBoard>("/challenges", { challenge: { key } }), keys.challenges);

export const useStopChallenge = () => useInvalidating((id: string) => api.delete(`/challenges/${id}`), keys.challenges);

export const useHealthStatus = () => useQuery({ queryKey: keys.health, queryFn: () => api.get<HealthStatus>("/health") });

export const useConnectHealth = () =>
  useInvalidating((source: "apple_health" | "health_connect") => api.post<HealthStatus>("/health/connect", { source }), keys.health, keys.subscription, keys.steps);

export const useDisconnectHealth = () =>
  useInvalidating(() => api.delete("/health/connection"), keys.health, keys.subscription, keys.weighIns, keys.workouts, keys.activitySuggestion, keys.steps);

export const useShareActivityWithCoach = () =>
  useInvalidating((share: boolean) => api.patch<HealthStatus>("/health", { share_activity_with_coach: share }), keys.health);

// Only asked for when connected; the server also returns null unless a month of data disagrees with the chosen level.
export const useActivitySuggestion = (enabled: boolean) =>
  useQuery({ queryKey: keys.activitySuggestion, queryFn: () => api.get<{ suggestion: ActivitySuggestion | null }>("/health/activity_suggestion"), enabled });

export const useDismissActivitySuggestion = () =>
  useInvalidating(() => api.post("/health/activity_suggestion/dismiss"), keys.activitySuggestion);
