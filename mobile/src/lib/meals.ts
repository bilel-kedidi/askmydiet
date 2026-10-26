import type { MealLog } from "@/api/types";

export type Favorite = Pick<MealLog, "name" | "calories" | "protein_g" | "carbs_g" | "fat_g" | "meal_type"> & { count: number };

/**
 * Meals worth one-tap re-logging: the same name and calories eaten more than once (or the latest few if nothing repeats),
 * most often eaten first. Expects `meals` newest first, as the API returns them.
 */
export function favoriteMeals(meals: MealLog[], limit = 6): Favorite[] {
  const byKey = new Map<string, Favorite>();
  for (const m of meals) {
    const key = `${m.name.trim().toLowerCase()}|${m.calories}`;
    const seen = byKey.get(key);
    if (seen) seen.count += 1;
    else byKey.set(key, { name: m.name.trim(), calories: m.calories, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, meal_type: m.meal_type, count: 1 });
  }
  // Array.prototype.sort is stable, so ties keep their newest-first order.
  return [...byKey.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
