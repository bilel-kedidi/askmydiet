import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { api } from "@/api/client";
import type { User } from "@/api/types";
import { useAuth } from "@/stores/auth";
import { deviceTimeZone } from "./dates";

/**
 * Check-ins, the evening recap and reminders fire on the user's own clock, so the server must know the phone's time zone.
 * It is sent at sign-up; this keeps it right after travel or a change of zone, checked on launch and whenever the app
 * comes back to the foreground. Renders nothing.
 */
export function TimeZoneSync() {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const [zone, setZone] = useState(deviceTimeZone());

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setZone(deviceTimeZone());
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!user || user.time_zone === zone) return;
    api.patch<User>("/account", { user: { time_zone: zone } }).then(setUser).catch(() => {});
  }, [user, zone, setUser]);

  return null;
}
