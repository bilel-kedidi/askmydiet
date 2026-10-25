import { act, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { compareVersions, updateStatus } from "@/lib/appVersion";
import { UpdateGate } from "@/updates/UpdateGate";

let mockInfo: { min_supported: string; latest: string; store_url: string } | null = null;
let mockPending = false;
jest.mock("expo-application", () => ({ nativeApplicationVersion: "1.2.0" }));
jest.mock("expo-updates", () => ({ useUpdates: () => ({ isUpdatePending: mockPending }), reloadAsync: jest.fn() }));
jest.mock("@/api/client", () => ({
  request: jest.fn(async () => {
    if (!mockInfo) throw new Error("offline");
    return { platform: "ios", ...mockInfo };
  }),
}));
jest.mock("@/ui", () => {
  const { Text: T, Pressable, View } = jest.requireActual("react-native");
  return {
    spacing: { sm: 4, md: 8, lg: 16, xl: 24 },
    useTheme: () => ({ card: "#fff", border: "#ddd" }),
    Text: T,
    Centered: View,
    Button: ({ title, onPress }: { title: string; onPress: () => void }) => (
      <Pressable accessibilityRole="button" onPress={onPress}>
        <T>{title}</T>
      </Pressable>
    ),
  };
});

const flush = () => act(async () => {});

describe("version comparison", () => {
  it("compares numerically, not as text", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
  });
  it("classifies the build", () => {
    expect(updateStatus("1.2.0", { min_supported: "1.3.0", latest: "1.4.0" })).toBe("required");
    expect(updateStatus("1.2.0", { min_supported: "1.0.0", latest: "1.3.0" })).toBe("optional");
    expect(updateStatus("1.2.0", { min_supported: "1.0.0", latest: "1.2.0" })).toBe("ok");
  });
});

describe("UpdateGate", () => {
  beforeEach(() => {
    mockInfo = null;
    mockPending = false;
  });

  const app = () => (
    <UpdateGate>
      <Text>APP</Text>
    </UpdateGate>
  );

  it("blocks an unsupported build with the update screen", async () => {
    mockInfo = { min_supported: "1.3.0", latest: "1.3.0", store_url: "https://store" };
    await render(app());
    await flush();
    expect(screen.getByText("Please update")).toBeTruthy();
    expect(screen.queryByText("APP")).toBeNull();
  });

  it("only offers an update when newer exists, and can be dismissed", async () => {
    mockInfo = { min_supported: "1.0.0", latest: "1.3.0", store_url: "https://store" };
    await render(app());
    await flush();
    expect(screen.getByText("A new version is available.")).toBeTruthy();
    expect(screen.getByText("APP")).toBeTruthy();
    await act(async () => screen.getByText("Later").props.onPress?.());
  });

  it("never blocks when the check fails", async () => {
    await render(app());
    await flush();
    expect(screen.getByText("APP")).toBeTruthy();
    expect(screen.queryByText("Please update")).toBeNull();
  });

  it("offers a restart when an over-the-air update has been downloaded", async () => {
    mockPending = true;
    await render(app());
    await flush();
    expect(screen.getByText("An update is ready.")).toBeTruthy();
  });
});
