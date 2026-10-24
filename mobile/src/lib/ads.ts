/**
 * Where ads may appear. Only calm, read-only screens: never the coach chat, onboarding, any form, the paywall,
 * or anything shown while a user is in wellbeing mode (the server turns ads off for them via `ads_enabled`).
 */
export type AdPlacement = "today_bottom" | "meals_bottom" | "weight_bottom";

/**
 * Ad requests must never carry health data (weight, goals, meals, coach text) and default to non-personalised.
 * These are the only targeting options the app will ever pass to an ad network.
 */
export const AD_REQUEST_OPTIONS = { requestNonPersonalizedAdsOnly: true, keywords: [] as string[] } as const;
