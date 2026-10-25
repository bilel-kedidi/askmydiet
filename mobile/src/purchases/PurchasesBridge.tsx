import { useEffect } from "react";

import { useAuth } from "@/stores/auth";
import { forget, identify } from "./index";

/** Keeps RevenueCat's idea of "who is this" in step with the signed-in user. Renders nothing. */
export function PurchasesBridge() {
  const userId = useAuth((s) => s.user?.id);
  useEffect(() => {
    if (userId) identify(userId).catch(() => {});
    else forget().catch(() => {});
  }, [userId]);
  return null;
}
