import { useColorScheme } from "react-native";

const light = {
  bg: "#F6F7F9", card: "#FFFFFF", text: "#14181F", muted: "#6B7280", border: "#E3E6EB",
  primary: "#16A34A", onPrimary: "#FFFFFF", danger: "#DC2626", warn: "#D97706", track: "#E5E7EB",
};
const dark: typeof light = {
  bg: "#0E1116", card: "#171B22", text: "#F3F4F6", muted: "#9CA3AF", border: "#2A303A",
  primary: "#22C55E", onPrimary: "#06210F", danger: "#F87171", warn: "#FBBF24", track: "#2A303A",
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
