import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Recipe } from "@/api/types";
import { RecipeCard } from "@/ui/RecipeCard";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const recipe: Recipe = {
  id: "r1", title: "Carrot-courgette wraps", emoji: "🌯", servings: 4, calories_per_serving: 140, protein_g_per_serving: 9, created_at: "2026-11-02T10:00:00Z",
  ingredients: ["2 courgettes", "1 carrot", "4 eggs", "100 g mozzarella", "30 g oats"], steps: ["Grate", "Mix", "Bake"],
};

it("summarises the recipe and opens it", async () => {
  await render(<RecipeCard recipe={recipe} />);
  expect(screen.getByText("Carrot-courgette wraps")).toBeTruthy();
  expect(screen.getByText("🌯")).toBeTruthy();
  expect(screen.getByText("Serves 4 · 140 kcal / serving · 9 g protein")).toBeTruthy();
  expect(screen.getByText("• 4 eggs")).toBeTruthy();
  expect(screen.queryByText("• 100 g mozzarella")).toBeNull();
  expect(screen.getByText("+2 more")).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: "Start cooking" }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/recipe", params: { id: "r1" } });
});

it("shows a plate when the coach sent no emoji", async () => {
  await render(<RecipeCard recipe={{ ...recipe, emoji: null }} />);
  expect(screen.getByText("🍽️")).toBeTruthy();
});
