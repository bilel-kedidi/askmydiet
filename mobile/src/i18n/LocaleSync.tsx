import { useEffect } from "react";

import { api } from "@/api/client";
import type { User } from "@/api/types";
import { useAuth } from "@/stores/auth";
import { deviceLanguage } from "./index";

/**
 * The coach, check-ins and notifications are written server-side, so the server must know the phone's language.
 * Sent at sign-up and again whenever the device language no longer matches what the server has. Renders nothing.
 */
export function LocaleSync() {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const lang = deviceLanguage();

  useEffect(() => {
    if (!user || user.locale === lang) return;
    api.patch<User>("/account", { user: { locale: lang } }).then(setUser).catch(() => {});
  }, [user, lang, setUser]);

  return null;
}
