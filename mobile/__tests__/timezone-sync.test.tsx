import { render, waitFor } from "@testing-library/react-native";

import { api } from "@/api/client";
import { TimeZoneSync } from "@/lib/TimeZoneSync";
import { useAuth } from "@/stores/auth";

jest.mock("@/api/client", () => ({ api: { patch: jest.fn() }, configureClient: jest.fn() }));
jest.mock("@/lib/googleSignIn", () => ({ getGoogleIdToken: jest.fn() }));
jest.mock("@/lib/dates", () => ({ deviceTimeZone: () => "Africa/Tunis" }));

const user = (time_zone: string) => ({ id: "u1", email: "a@b.co", name: null, time_zone, locale: "fr", unit_system: "metric" }) as never;

beforeEach(() => (api.patch as jest.Mock).mockReset());

it("sends the phone's time zone when the server has a different one", async () => {
  (api.patch as jest.Mock).mockResolvedValue(user("Africa/Tunis"));
  useAuth.setState({ user: user("UTC") });
  render(<TimeZoneSync />);
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/account", { user: { time_zone: "Africa/Tunis" } }));
  await waitFor(() => expect(useAuth.getState().user?.time_zone).toBe("Africa/Tunis"));
});

it("does nothing when the zone already matches", () => {
  useAuth.setState({ user: user("Africa/Tunis") });
  render(<TimeZoneSync />);
  expect(api.patch).not.toHaveBeenCalled();
});
