import { render, screen } from "@testing-library/react-native";

import Nutrition from "@/app/(app)/nutrition";

const base = { id: "1", plan_item_id: null, eaten_on: "2026-10-26", calorie_source: "manual", estimate_details: {}, has_photo: false, photo_path: null };
let mockMeals: unknown[] = [];
let mockMacros: { protein_g: number; carbs_g: number; fat_g: number; targets: { protein_g: number; carbs_g: number; fat_g: number } | null; share_pct: { protein: number | null; carbs: number | null; fat: number | null }; meals_total: number; meals_without_macros: number; protein_tip: { avg_g: number; target_g: number; days: number } | null } = { protein_g: 50, carbs_g: 70, fat_g: 25, targets: { protein_g: 120, carbs_g: 200, fat_g: 60 }, share_pct: { protein: 28, carbs: 40, fat: 32 }, meals_total: 3, meals_without_macros: 1, protein_tip: { avg_g: 50, target_g: 112, days: 4 } };

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/ui/AuthImage", () => ({ AuthImage: () => null }));
jest.mock("@/api/hooks", () => ({
  useDashboard: () => ({ data: { calories: { consumed: 1000, target: 1911, remaining: 911 }, macros: mockMacros }, isPending: false, error: null, refetch: jest.fn() }),
  useMealsOn: () => ({ data: { data: mockMeals }, isPending: false, error: null, refetch: jest.fn() }),
}));

describe("Nutrition", () => {
  it("shows the day's calories, the macro split and each meal with its macros", async () => {
    mockMeals = [
      { ...base, id: "a", meal_type: "lunch", name: "Chicken salad", calories: 520, protein_g: 40, carbs_g: 30.5, fat_g: 20, logged_at: "2026-10-26T12:00:00Z" },
      { ...base, id: "b", meal_type: "breakfast", name: "Toast", calories: 180, protein_g: null, carbs_g: null, fat_g: null, logged_at: "2026-10-26T08:00:00Z" },
    ];
    await render(<Nutrition />);

    expect(screen.getByText("1000 of 1911 kcal")).toBeTruthy();
    expect(screen.getByText("Protein")).toBeTruthy();
    expect(screen.getByText("50 of 120 g")).toBeTruthy();
    expect(screen.getByText("70 of 200 g")).toBeTruthy();
    expect(screen.getByText("28% of macro calories")).toBeTruthy();
    expect(screen.getByText(/Targets are a guide/)).toBeTruthy();
    expect(screen.getByText("1 of 3 meals have no macros, so these totals are partial.")).toBeTruthy();
    expect(screen.getByText("P 40 g · C 30.5 g · F 20 g")).toBeTruthy();
    // breakfast comes before lunch, and a meal without macros shows no macro line
    const names = screen.getAllByText(/Toast|Chicken salad/).map((n) => n.props.children);
    expect(names).toEqual(["Toast", "Chicken salad"]);
    expect(screen.getAllByText(/^P \d/)).toHaveLength(1);
    expect(screen.getByText("Protein tip")).toBeTruthy();
    expect(screen.getByText(/averaged 50 g a day, under a rough guide of 112 g/)).toBeTruthy();
  });

  it("explains when nothing has macros yet, and when nothing was eaten", async () => {
    mockMeals = [];
    mockMacros = { protein_g: 0, carbs_g: 0, fat_g: 0, targets: null, share_pct: { protein: null, carbs: null, fat: null }, meals_total: 0, meals_without_macros: 0, protein_tip: null };
    await render(<Nutrition />);
    expect(screen.getByText(/No macros yet/)).toBeTruthy();
    expect(screen.getByText("No meals logged yet today.")).toBeTruthy();
    expect(screen.queryByText("Protein tip")).toBeNull();
  });
});
