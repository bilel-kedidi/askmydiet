import * as Sentry from "@sentry/react-native";

import { SENTRY_DSN } from "@/lib/config";

/**
 * Crash and error reporting. Sends only errors and device info: no personal data (sendDefaultPii off), no request
 * bodies, and no screenshots or view hierarchy, since the app shows meals, weight and coach chat.
 */
export function initMonitoring() {
  if (!SENTRY_DSN) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    sendDefaultPii: false,
    enableAutoSessionTracking: true,
    attachScreenshot: false,
    attachViewHierarchy: false,
    tracesSampleRate: 0,
    beforeBreadcrumb: (b) => (b.category === "xhr" || b.category === "fetch" || b.category === "console" ? null : b),
  });
}

export const reportError = (e: unknown) => {
  if (SENTRY_DSN) Sentry.captureException(e);
};

/** Ties reports to the server's user id (never the email), so one user's crashes can be found. */
export const setMonitoringUser = (id: string | null) => {
  if (SENTRY_DSN) Sentry.setUser(id ? { id } : null);
};
