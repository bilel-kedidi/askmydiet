import type { MealLog } from "@/api/types";
import { favoriteMeals } from "@/lib/meals";

const meal = (name: string, calories: number, id = name + calories): MealLog =>
  ({ id, name, calories, meal_type: "breakfast", protein_g: null, carbs_g: null, fat_g: null }) as MealLog;

describe("favoriteMeals", () => {
  it("puts meals eaten most often first and merges case and spacing", () => {
    const f = favoriteMeals([meal("Oatmeal", 300), meal("Salad", 200), meal(" oatmeal ", 300, "x"), meal("Oatmeal", 300, "y")]);
    expect(f.map((x) => [x.name, x.count])).toEqual([["Oatmeal", 3], ["Salad", 1]]);
  });

  it("treats the same name with different calories as a different meal", () => {
    expect(favoriteMeals([meal("Pasta", 500), meal("Pasta", 700)])).toHaveLength(2);
  });

  it("keeps newest first on ties and respects the limit", () => {
    const f = favoriteMeals([meal("A", 1), meal("B", 2), meal("C", 3)], 2);
    expect(f.map((x) => x.name)).toEqual(["A", "B"]);
  });
});
