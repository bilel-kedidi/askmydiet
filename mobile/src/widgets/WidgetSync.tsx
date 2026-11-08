import { useEffect } from "react";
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

  useEffect(() => {
    if (dash) void publishWidgets(buildSnapshot(dash, fast, units));
  }, [dash, fast, units, i18n.language]);

  return null;
}
