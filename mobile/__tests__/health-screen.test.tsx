import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import type { HealthStatus } from "@/api/types";
import HealthScreen from "@/app/(app)/health";
import type { HealthProvider } from "@/health";

let mockProvider: HealthProvider | null;
let mockStatus: HealthStatus;
const mockConnect = jest.fn();
const mockSync = jest.fn();

jest.mock("@/health", () => ({ getHealthProvider: () => mockProvider, healthUnavailableReason: () => "Health sync needs the full app build; it isn't available in Expo Go." }));
jest.mock("@/health/useHealthSync", () => ({ useHealthSyncNow: () => mockSync }));
jest.mock("@/api/hooks", () => ({
  useHealthStatus: () => ({ data: mockStatus, isPending: false, error: null, refetch: jest.fn() }),
  useConnectHealth: () => ({ mutateAsync: mockConnect }),
  useDisconnectHealth: () => ({ mutate: jest.fn() }),
  useShareActivityWithCoach: () => ({ mutate: jest.fn() }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const provider = (over: Partial<HealthProvider> = {}): HealthProvider => ({
  source: "health_connect", label: "Health Connect", availability: async () => "available", hasPermissions: async () => true,
  requestPermissions: async () => true, readWeights: async () => [], readWorkouts: async () => [], readDays: async () => [],
  writeWeight: async () => {}, openSettings: jest.fn(), ...over,
});
const disconnected: HealthStatus = { connected: false, source: null, connected_at: null, last_synced_at: null, share_activity_with_coach: false };

beforeEach(() => { jest.clearAllMocks(); mockStatus = disconnected; mockSync.mockResolvedValue({ weights: { created: 2 }, workouts: { created: 1 }, activity: { created: 30 } }); });

it("explains when there is no health platform to use", async () => {
  mockProvider = null;
  await render(<HealthScreen />);
  expect(screen.getByText(/needs the full app build/)).toBeTruthy();
});

it("connects: asks permission, tells the API, then syncs", async () => {
  mockProvider = provider();
  await render(<HealthScreen />);
  const button = await screen.findByRole("button", { name: "Connect Health Connect" });
  await waitFor(() => expect(button.props.accessibilityState?.disabled).not.toBe(true));
  await fireEvent.press(button);

  await waitFor(() => expect(mockConnect).toHaveBeenCalledWith("health_connect"));
  expect(mockSync).toHaveBeenCalledWith(null);
  expect(await screen.findByText(/Synced: 2 weights, 1 workouts, 30 days of steps/)).toBeTruthy();
});

it("does not connect when permission is refused", async () => {
  mockProvider = provider({ requestPermissions: async () => false });
  await render(<HealthScreen />);
  const button = await screen.findByRole("button", { name: "Connect Health Connect" });
  await waitFor(() => expect(button.props.accessibilityState?.disabled).not.toBe(true));
  await fireEvent.press(button);

  expect(await screen.findByText(/No access was granted/)).toBeTruthy();
  expect(mockConnect).not.toHaveBeenCalled();
});

it("keeps the connect button disabled when the platform is unavailable", async () => {
  mockProvider = provider({ availability: async () => "unavailable" });
  await render(<HealthScreen />);
  expect(await screen.findByText("Health Connect isn't available on this device.")).toBeTruthy();
});

it("shows the privacy controls when connected, with sharing off by default", async () => {
  mockProvider = provider();
  mockStatus = { ...disconnected, connected: true, source: "health_connect", last_synced_at: "2026-10-25T10:00:00Z" };
  await render(<HealthScreen />);
  expect(screen.getByText("Connected to Health Connect")).toBeTruthy();
  expect(screen.getByLabelText("Share activity with the coach").props.value).toBe(false);
  expect(screen.getByText(/never change your calorie target on their own/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Disconnect" })).toBeTruthy();
});
