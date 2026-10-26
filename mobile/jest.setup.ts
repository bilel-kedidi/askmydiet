/// <reference types="jest" />
jest.mock("expo-localization", () => ({ getLocales: jest.fn(() => [{ languageCode: "en", languageTag: "en-US", regionCode: "US" }]) }));
import "@/i18n";
jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

// The native purchases module is not available under Jest.
jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: { configure: jest.fn(), logIn: jest.fn(), logOut: jest.fn(), getOfferings: jest.fn(), purchasePackage: jest.fn(), restorePurchases: jest.fn() },
}));

import i18n from "@/i18n";
void i18n.changeLanguage("en");

// Crash reporting is off in tests (and the Sentry package ships ES modules jest doesn't transform).
jest.mock("@/lib/monitoring", () => ({ initMonitoring: jest.fn(), reportError: jest.fn(), setMonitoringUser: jest.fn() }));
