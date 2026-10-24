import { render, screen } from "@testing-library/react-native";

import type { Subscription } from "@/api/types";
import { AD_REQUEST_OPTIONS } from "@/lib/ads";
import { AdSlot } from "@/ui/AdSlot";

let mockData: Partial<Subscription> | undefined;
jest.mock("@/api/hooks", () => ({ useSubscription: () => ({ data: mockData }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe("AdSlot", () => {
  it("shows when the server says ads are on", async () => {
    mockData = { ads_enabled: true };
    await render(<AdSlot placement="today_bottom" />);
    expect(screen.getByLabelText("Advertisement (today_bottom)")).toBeTruthy();
    expect(screen.getByText("Remove ads with Premium")).toBeTruthy();
  });

  it.each([
    ["premium or wellbeing mode (server turned ads off)", { ads_enabled: false }],
    ["the plan still loading", undefined],
  ])("renders nothing for %s", async (_name, data) => {
    mockData = data as Partial<Subscription> | undefined;
    await render(<AdSlot placement="meals_bottom" />);
    expect(screen.queryByLabelText(/Advertisement/)).toBeNull();
  });

  it("never sends targeting data to an ad network", () => {
    expect(AD_REQUEST_OPTIONS).toEqual({ requestNonPersonalizedAdsOnly: true, keywords: [] });
  });
});
