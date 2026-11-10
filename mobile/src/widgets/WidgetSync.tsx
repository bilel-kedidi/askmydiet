import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useTranslation } from "react-i18next";

import { useCurrentFast, useDashboard } from "@/api/hooks";
import { publishWidgets } from "@/lib/widgets";
import { selectUnits, useAuth } from "@/stores/auth";
import { buildSnapshot } from "./snapshot";

/** Keeps the home-screen widgets in step with today's data: runs whenever the dashboard or the fast changes. */
export function WidgetSync() {
  const { i18n } = useTranslation();
  const units = useAuth(selectUnits);
  const dash = useDashboard().data;
  const fast = useCurrentFast().data;

  // Android can't tick a widget on its own (its own timer is 30 min at best), so redraw it every minute while a fast runs
  // and the app is alive, and again as soon as the app comes to the front.
  const [minute, setMinute] = useState(0);
  const fasting = !!fast?.fast;
  useEffect(() => {
    const bump = () => setMinute((m) => m + 1);
    const id = fasting ? setInterval(bump, 60_000) : null;
    const sub = AppState.addEventListener("change", (s) => s === "active" && bump());
    return () => {
      if (id) clearInterval(id);
      sub.remove();
    };
  }, [fasting]);

  useEffect(() => {
    if (dash) void publishWidgets(buildSnapshot(dash, fast, units));
  }, [dash, fast, units, i18n.language, minute]);

  return null;
}
