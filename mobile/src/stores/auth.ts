import { create } from "zustand";

import { api, ApiError, configureClient } from "@/api/client";
import { queryClient } from "@/api/queryClient";
import type { AuthResponse, UnitSystem, User } from "@/api/types";
import { deviceLanguage } from "@/i18n";
import { deviceTimeZone } from "@/lib/dates";
import { deviceId } from "@/lib/deviceId";
import { getGoogleIdToken } from "@/lib/googleSignIn";
import { offlineQueue } from "@/lib/offlineQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { setMonitoringUser } from "@/lib/monitoring";
import { clearWidgets } from "@/lib/widgets";

type Status = "loading" | "signedOut" | "signedIn";

type AuthState = {
  status: Status;
  user: User | null;
  hydrate: () => Promise<void>;
  /**
   * Google is the only way in: it signs in the existing account or creates one. `beforeStart` runs once the token is
   * set, but before the app switches to the signed-in screens. Rejects with GoogleSignInCancelled if the sheet is closed.
   */
  signInWithGoogle: (input?: { unitSystem?: UnitSystem; beforeStart?: () => Promise<void> }) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  setUser: (user: User) => void;
  refreshUser: () => Promise<void>;
};

export const useAuth = create<AuthState>((set) => {
  const startSession = async ({ user, token }: AuthResponse, beforeStart?: () => Promise<void>) => {
    // Never show one account's cached chat, meals or plan to the next account on this device.
    queryClient.clear();
    await offlineQueue.clear();
    await tokenStorage.set(token);
    configureClient({ token });
    await beforeStart?.();
    set({ status: "signedIn", user });
    setMonitoringUser(user.id);
  };

  const endSession = async () => {
    configureClient({ token: null });
    await tokenStorage.clear();
    queryClient.clear();
    await offlineQueue.clear();
    set({ status: "signedOut", user: null });
    setMonitoringUser(null);
    void clearWidgets();
  };

  configureClient({ onUnauthorized: () => void endSession() });

  return {
    status: "loading",
    user: null,

    async hydrate() {
      const token = await tokenStorage.get();
      if (!token) return set({ status: "signedOut" });
      configureClient({ token });
      try {
        const user = await api.get<User>("/account");
        set({ status: "signedIn", user });
        setMonitoringUser(user.id);
      } catch (e) {
        // 401 already cleared the session via onUnauthorized; on network errors keep the token for next launch.
        if (!(e instanceof ApiError) || e.status !== 401) configureClient({ token: null });
        set({ status: "signedOut", user: null });
      }
    },

    async signInWithGoogle({ unitSystem, beforeStart } = {}) {
      const idToken = await getGoogleIdToken();
      const body = { id_token: idToken, device_id: await deviceId(), time_zone: deviceTimeZone(), locale: deviceLanguage(), unit_system: unitSystem };
      await startSession(await api.post<AuthResponse>("/auth/google", body, false), beforeStart);
    },

    async logout() {
      try {
        await api.delete("/auth/logout");
      } catch {
        // Token may already be invalid; local sign-out still proceeds.
      }
      await endSession();
    },

    async deleteAccount() {
      await api.delete("/account");
      await endSession();
    },

    setUser: (user) => set({ user }),

    async refreshUser() {
      try {
        set({ user: await api.get<User>("/account") });
      } catch {
        // keep the cached user; a 401 already signs out
      }
    },
  };
});

export const selectIsSignedIn = (s: AuthState) => s.status === "signedIn";
export const selectIsSignedOut = (s: AuthState) => s.status === "signedOut";

export const selectUnits = (s: AuthState) => s.user?.unit_system ?? "metric";
