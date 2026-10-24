import type { Profile } from "@/api/types";

export function isProfileComplete(p: Profile | undefined): boolean {
  return !!p && !!p.sex && !!p.birth_date && !!p.height_cm && !!p.activity_level &&
    !!p.start_weight_kg && !!p.target_weight_kg && !!p.daily_calorie_target;
}
