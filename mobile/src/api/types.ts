export type UnitSystem = "metric" | "imperial";
export type GoalType = "lose" | "maintain" | "gain";
export type Sex = "female" | "male";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type PlanKind = "meal" | "workout";
export type WorkoutStatus = "done" | "skipped";

export type User = {
  id: string;
  email: string;
  name: string | null;
  time_zone: string;
  locale: string;
  unit_system: UnitSystem;
  coach_checkins_enabled: boolean;
  email_confirmed: boolean;
  plan: "free" | "premium";
};

export type AuthResponse = { user: User; token: string };

export type Profile = {
  goal_type: GoalType;
  birth_date: string | null;
  sex: Sex | null;
  height_cm: number | null;
  activity_level: ActivityLevel | null;
  start_weight_kg: number | null;
  target_weight_kg: number | null;
  target_date: string | null;
  daily_calorie_target: number | null;
  daily_water_target_ml: number | null;
  water_target_ml: number;
  daily_step_target?: number | null;
};

export type CalorieSuggestion = {
  bmr: number;
  tdee: number;
  daily_deficit: number;
  suggested: number;
  floor_applied: boolean;
  calorie_floor: number;
};

export type PlanItem = {
  id: string;
  kind: PlanKind;
  title: string;
  category: string | null;
  time_of_day: string | null;
  days_of_week: number[];
  target_calories: number | null;
  target_duration_min: number | null;
  active: boolean;
};

export type PlanEntry = PlanItem & { status: "pending" | "done" | "skipped" };

export type SavedFood = {
  id: string;
  name: string;
  serving: string | null;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  /** For a batch (home brownies): portions still to eat; null for a food that never runs out. */
  portions_left: number | null;
  /** Last day the coach remembers it (YYYY-MM-DD), or null. */
  expires_on: string | null;
};

export type MealLog = {
  id: string;
  plan_item_id: string | null;
  eaten_on: string;
  meal_type: MealType;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  calorie_source: "manual" | "estimated";
  estimate_details: { confidence?: string; notes?: string; items?: { name: string; portion?: string; calories: number }[] };
  has_photo: boolean;
  photo_path: string | null;
  logged_at: string;
  /** The My foods entry this meal came from; its portions are counted against the batch. */
  saved_food_id?: string | null;
  portions?: number | null;
};

export type WorkoutLog = {
  id: string;
  plan_item_id: string | null;
  performed_on: string;
  workout_type: string;
  duration_min: number | null;
  status: WorkoutStatus;
  calories_burned: number | null;
};

export type WeighIn = { id: string; measured_on: string; weight_kg: number; note: string | null };
export type Fast = { id: string; protocol: string; target_hours: number; started_at: string; ended_at: string | null; goal_at: string; elapsed_seconds: number; completed: boolean };
export type FastProtocol = { key: string; hours: number | null; premium: boolean; available: boolean; locked?: "premium" | "wellbeing" | null };
export type CurrentFast = { fast: Fast | null; protocols: FastProtocol[]; meal_logged_at?: string | null; wellbeing_max_hours?: number | null };

export type WaistMeasurement = { id: string; measured_on: string; waist_cm: number };

/** One day of calories eaten against calories burned (an estimate). `kind` is null for days without a verdict. */
export type EnergyDay = { date: string; eaten: number; burned: number | null; balance: number | null; kind: "loss" | "gain" | "even" | null };

export type CoachLink = { linked: boolean; nutritionist: { name: string } | null };

export type WeeklyBudget = {
  status: "on_track" | "week_over" | "today_over";
  wellbeing_mode?: boolean;
  from: string;
  to: string;
  daily_target: number;
  weekly_budget: number;
  eaten_kcal: number;
  remaining_kcal: number;
  today_over_kcal: number;
  week_over_kcal: number;
  adjusted_target: number | null;
  daily_cut: number;
  plan_days: number;
  recovered_kcal: number;
  leftover_kcal: number;
  days: { date: string; target: number; eaten: number | null }[];
  balance_kcal: number | null;
  light_snacks: { key: "herbal_tea" | "cucumber_tomato" | "orange" | "apple" | "yogurt"; kcal: number }[];
};

export type Dashboard = {
  date: string;
  weekly_budget?: WeeklyBudget | null;
  low_intake_yesterday?: boolean;
  low_intake_one_meal?: boolean;
  calories: { consumed: number; target: number | null; remaining: number | null; burned?: number | null };
  macros: { protein_g: number; carbs_g: number; fat_g: number; targets: { protein_g: number; carbs_g: number; fat_g: number } | null; share_pct: { protein: number | null; carbs: number | null; fat: number | null }; meals_total: number; meals_without_macros: number; protein_tip: { avg_g: number; target_g: number; days: number } | null };
  water: { consumed_ml: number; target_ml: number | null };
  activity: { steps: number; active_kcal: number | null; step_target?: number | null } | null;
  workouts_done: number;
  streak_days: number;
  best_streak_days: number;
  streak_milestone: number | null;
  wellbeing_mode: boolean;
  workouts_planned?: number;
  weight: { latest_kg: number | null; start_kg: number | null; target_kg: number | null; goal_type: GoalType | null; progress_pct: number | null };
};

export type DaySummaries = {
  target: number | null;
  goal_type: GoalType | null;
  wellbeing_mode: boolean;
  low_intake_kcal: number;
  days: { date: string; calories: number }[];
};

export type WeeklySummary = {
  from: string;
  to: string;
  target: number | null;
  days: { date: string; calories: number; water_ml: number }[];
  avg_calories: number | null;
  days_logged: number;
  workouts_done: number;
  workouts_skipped: number;
  weight_change_kg: number | null;
};

export type ReminderKind = "meal" | "workout" | "weigh_in" | "water";

export type Reminder = {
  id: string;
  kind: ReminderKind;
  meal_type: MealType | null;
  title: string | null;
  local_time: string;
  days_of_week: number[];
  enabled: boolean;
};

export type ToolEvent = { name: string; summary: string; proposal_id?: string; recipe_id?: string };

export type ProposalChange = {
  action: "add" | "update" | "remove" | "set_calorie_target";
  plan_item_id?: string;
  fields?: Partial<PlanItem>;
  calories?: number;
};

export type PlanChangeProposal = {
  id: string;
  summary: string;
  status: "pending" | "accepted" | "rejected";
  changes: ProposalChange[];
};

export type Recipe = {
  id: string;
  title: string;
  emoji: string | null;
  servings: number;
  calories_per_serving: number | null;
  protein_g_per_serving: number | null;
  ingredients: string[];
  steps: string[];
  source?: "coach" | "catalog";
  photo_path?: string | null;
  /** Changes when the photo does (see recipePhotoPath). Missing from older servers. */
  photo_version?: string | null;
  minutes?: number | null;
  meal_type?: MealType | null;
  created_at: string;
};

export type RecipePreferences = {
  country: string | null;
  diet: "none" | "vegetarian" | "vegan" | "pescatarian" | "halal" | "kosher";
  styles: string[];
  allergens: string[];
  excluded_foods: string[];
  equipment: string[];
  max_minutes: number;
  budget: "low" | "medium" | "high";
  household: number;
};
export type RecipePreferencesResponse = { preferences: RecipePreferences; configured: boolean };

export type CoachMessage = {
  id: string;
  role: "user" | "assistant";
  kind: "chat" | "checkin" | "safety";
  status: "complete" | "streaming" | "failed";
  error_code: string | null;
  content: string;
  /** Authenticated GET path of the picture the user sent with this message, if any. */
  photo_path?: string | null;
  tool_events: ToolEvent[];
  created_at: string;
  proposals: PlanChangeProposal[];
  recipes: Recipe[];
};

export type CoachConversation = {
  id: string;
  safety_mode: boolean;
  has_more: boolean;
  data: CoachMessage[];
};

/** One past chat in the history list. */
export type CoachChat = { id: string; title: string | null; last_message_at: string | null; current: boolean };

export type WaterLog = { id: string; logged_on: string; amount_ml: number; logged_at: string };

export type GoalPace = {
  weekly_kg: number;
  daily_calories: number;
  floor_applied: boolean;
  effective_weekly_kg: number;
  weeks: number | null;
  target_date: string | null;
  recommended: boolean;
  caution: string | null;
};

export type GoalPreview = {
  goal_type: GoalType;
  goal_recommended: boolean;
  bmi: number;
  bmi_category: "underweight" | "healthy" | "overweight" | "obese";
  healthy_weight_range_kg: [number, number];
  loss_recommended: boolean;
  suggested_target_kg: number;
  target_options: { label: string; weight_kg: number }[];
  target_weight_kg: number;
  target_error: string | null;
  kg_to_change: number;
  recommended_pace_kg_per_week: number;
  estimated_date_at_recommended_pace: string | null;
  paces: GoalPace[];
  warnings: string[];
};

export type GoalPreviewParams = {
  goal_type?: GoalType;
  height_cm: number;
  weight_kg: number;
  sex?: Sex;
  birth_date?: string;
  activity_level?: ActivityLevel;
  target_weight_kg?: number;
};

export type MealEstimate = {
  name: string;
  meal_type: MealType;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  confidence: "low" | "medium" | "high";
  notes: string;
  items: { name: string; portion: string; calories: number }[];
};

export type MealEstimateResponse = { estimate: MealEstimate; photo_signed_id: string | null };

export type Subscription = {
  plan: "free" | "premium";
  premium: boolean;
  sponsored_by: string | null;
  /** When the nutritionist's sponsored Premium ends (null = open-ended). */
  sponsored_until?: string | null;
  /** Set when the nutritionist's sponsored Premium has run out: the user renews through them. */
  sponsor_expired_by?: string | null;
  expires_at: string | null;
  limits: { coach_messages_per_day: number; estimates_per_day: number };
  usage: { coach_messages_today: number; estimates_today: number };
  features: { ai_checkins: boolean; recipe_catalog?: boolean };
  trial?: boolean;
  upgrade_available: boolean;
  ads_enabled: boolean;
  premium_limits: { coach_messages_per_day: number; estimates_per_day: number; ai_checkins: boolean; ads: boolean };
};

export type Promo = {
  id: string;
  title: string;
  body: string | null;
  badge: string | null;
  image_url: string | null;
  plan_label: string | null;
  price_label: string | null;
  old_price_label: string | null;
  cta_label: string | null;
  /** https link to leave the app for (web checkout); null = open the in-app Premium screen. */
  cta_url: string | null;
  starts_at: string;
  ends_at: string;
};

export type PromoResponse = { promo: Promo | null; server_time: string };

export type HealthStatus = {
  connected: boolean;
  source: "apple_health" | "health_connect" | null;
  connected_at: string | null;
  last_synced_at: string | null;
  share_activity_with_coach: boolean;
};

export type ChallengeKey = "log_meals" | "water" | "steps" | "habit";
export type ChallengeDay = { date: string; done: boolean | null };
export type ActiveChallenge = {
  id: string;
  key: ChallengeKey;
  started_on: string;
  ends_on: string;
  length: number;
  goal: number;
  threshold: number | null;
  done_days: number;
  today_done: boolean;
  days_left: number;
  reachable: boolean;
  days: ChallengeDay[];
};
export type ChallengeBoard = {
  available: boolean;
  active: ActiveChallenge | null;
  catalog: { key: ChallengeKey; length: number; goal: number; needs_health: boolean }[];
  completed: { key: ChallengeKey; completed_on: string }[];
};

export type StepDay = { date: string; steps: number | null };

export type StepSummary = {
  connected: boolean;
  target: number | null;
  today: number | null;
  average: number | null;
  days_reached: number | null;
  days: StepDay[];
};

export type SyncCounts = { created: number; updated: number; skipped: number; invalid: number };
export type SyncResponse = { weights: SyncCounts; workouts: SyncCounts; activity: SyncCounts; errors: string[] };

export type ActivitySuggestion = {
  current_level: ActivityLevel;
  suggested_level: ActivityLevel;
  avg_steps: number;
  days_with_data: number;
  current_calorie_target: number;
  suggested_calorie_target: number;
};

export type ProgressPhoto = { id: string; taken_on: string; note: string | null; photo_path: string };
