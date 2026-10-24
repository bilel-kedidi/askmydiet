export type UnitSystem = "metric" | "imperial";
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
  unit_system: UnitSystem;
  coach_checkins_enabled: boolean;
};

export type AuthResponse = { user: User; token: string };

export type Profile = {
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
  logged_at: string;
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

export type Dashboard = {
  date: string;
  calories: { consumed: number; target: number | null; remaining: number | null };
  water: { consumed_ml: number; target_ml: number | null };
  workouts_done: number;
  streak_days: number;
  weight: { latest_kg: number | null; start_kg: number | null; target_kg: number | null; progress_pct: number | null };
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
  title: string | null;
  local_time: string;
  days_of_week: number[];
  enabled: boolean;
};

export type ToolEvent = { name: string; summary: string; proposal_id?: string };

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

export type CoachMessage = {
  id: string;
  role: "user" | "assistant";
  kind: "chat" | "checkin" | "safety";
  content: string;
  tool_events: ToolEvent[];
  created_at: string;
  proposals: PlanChangeProposal[];
};

export type CoachConversation = {
  id: string;
  safety_mode: boolean;
  has_more: boolean;
  data: CoachMessage[];
};

export type WaterLog = { id: string; logged_on: string; amount_ml: number; logged_at: string };
