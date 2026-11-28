import { render, screen } from "@testing-library/react-native";

import { LowIntakeCard } from "@/ui/LowIntakeCard";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

it("encourages proper meals without showing a number", async () => {
  await render(<LowIntakeCard />);
  expect(screen.getByText(/your body needs more/)).toBeTruthy();
  expect(screen.queryByText(/\d/)).toBeNull();
});

it("says one meal has to cover the day for someone who eats once a day", async () => {
  await render(<LowIntakeCard oneMeal />);
  expect(screen.getByText(/that meal needs to cover your whole day/)).toBeTruthy();
});
