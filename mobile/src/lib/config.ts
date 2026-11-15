import { Platform } from "react-native";

const fallback = Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? fallback;

// Required by both stores for subscriptions and health data. Point these at your published pages per build profile.
export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL ?? "https://askmydiet.com/privacy";
export const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL ?? "https://askmydiet.com/terms";

// Crash and error reporting. Off when no DSN is set (development, tests).
export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;

// Google sign-in (the only way to sign in). The web client id is the one the API verifies tokens against
// (GOOGLE_CLIENT_IDS on the server); the iOS one is needed on iPhone. app.json also needs the iOS reversed client id.
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
