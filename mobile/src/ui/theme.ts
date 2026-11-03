import { useColorScheme } from "react-native";

const light = {
  bg: "#EDF4FB", card: "#FFFFFF", text: "#14181F", muted: "#6B7280", border: "#E3EAF3",
  primary: "#16A34A", onPrimary: "#FFFFFF", danger: "#DC2626", warn: "#D97706", track: "#E8ECF2",
  tint: "#F0FBF6", selectedBorder: "#6CCBA3", blue: "#5AA0E6",
  carbs: "#EC5B99", protein: "#5B7CF0", fat: "#8B5CF6", steps: "#F0933F",
};
const dark: typeof light = {
  bg: "#0E1116", card: "#171B22", text: "#F3F4F6", muted: "#9CA3AF", border: "#2A303A",
  primary: "#22C55E", onPrimary: "#06210F", danger: "#F87171", warn: "#FBBF24", track: "#2A303A",
  tint: "#12281D", selectedBorder: "#3FA97C", blue: "#6DB1F2",
  carbs: "#F472B6", protein: "#7C95F7", fat: "#A78BFA", steps: "#F6A65F",
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);

/** The soft blue-to-green-to-yellow used on primary buttons, rings and the progress bar. */
export const gradient = { from: "#A9D4F2", mid: "#66C79B", to: "#E8EE6E" } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
