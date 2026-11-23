import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

export type Appearance = "light" | "dark";

const KEY = "appearance";

type State = { mode: Appearance; hydrate: () => Promise<void>; setMode: (mode: Appearance) => void };

/** Light unless the user switched to dark in Settings; the choice is remembered on the device. */
export const useAppearance = create<State>((set) => ({
  mode: "light",
  async hydrate() {
    try {
      const saved = await SecureStore.getItemAsync(KEY);
      if (saved === "light" || saved === "dark") set({ mode: saved });
    } catch {
      // keep the default
    }
  },
  setMode(mode) {
    set({ mode });
    void SecureStore.setItemAsync(KEY, mode).catch(() => {});
  },
}));

export const useIsDark = () => useAppearance((s) => s.mode === "dark");
