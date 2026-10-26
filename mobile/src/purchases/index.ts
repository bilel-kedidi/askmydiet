import { Platform } from "react-native";
import { t } from "@/i18n";
import Purchases, { type PurchasesPackage } from "react-native-purchases";

export type Plan = { id: string; title: string; price: string; period: string; trial: string | null; pkg: PurchasesPackage };

// Public SDK keys (safe to ship); one per store. Without a key purchases are simply unavailable.
const KEY = Platform.select({ ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY, android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY });

let configured = false;
let configuredFor: string | null = null;

export const purchasesAvailable = () => Boolean(KEY);

/** Identifies the signed-in user to RevenueCat by their server id, which is how the webhook finds them. */
export async function identify(userId: string): Promise<void> {
  if (!KEY || configuredFor === userId) return;
  if (!configured) {
    Purchases.configure({ apiKey: KEY, appUserID: userId });
    configured = true;
  } else {
    await Purchases.logIn(userId);
  }
  configuredFor = userId;
}

export async function forget(): Promise<void> {
  if (!configured || configuredFor === null) return;
  configuredFor = null;
  try {
    await Purchases.logOut();
  } catch {
    // already anonymous
  }
}

const PERIODS: Record<string, string> = { P1M: "month", P1Y: "year", P1W: "week", P3M: "threeMonths", P6M: "sixMonths" };

/** The packages of the current offering, with prices already formatted for the user's store and currency. */
export async function loadPlans(): Promise<Plan[]> {
  if (!KEY) return [];
  const offerings = await Purchases.getOfferings();
  return (offerings.current?.availablePackages ?? []).map((pkg) => {
    const p = pkg.product;
    const intro = p.introPrice && p.introPrice.price === 0 ? p.introPrice : null;
    const trial = intro ? t(`paywall.trial.${intro.periodUnit.toLowerCase()}`, { count: intro.periodNumberOfUnits }) : null;
    return { id: pkg.identifier, title: p.title.replace(/\s*\(.*\)$/, ""), price: p.priceString, period: PERIODS[p.subscriptionPeriod ?? ""] ? t(`paywall.period.${PERIODS[p.subscriptionPeriod ?? ""]}`) : "", trial, pkg };
  });
}

export class PurchaseCancelled extends Error {}

export async function buy(plan: Plan): Promise<void> {
  try {
    await Purchases.purchasePackage(plan.pkg);
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) throw new PurchaseCancelled();
    throw e;
  }
}

export async function restore(): Promise<boolean> {
  const info = await Purchases.restorePurchases();
  return Object.keys(info.entitlements.active).length > 0;
}
