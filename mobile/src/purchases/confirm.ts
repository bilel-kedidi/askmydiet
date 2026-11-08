import { api } from "@/api/client";
import type { Subscription } from "@/api/types";

// The store confirms the purchase to our server through RevenueCat's webhook, a few seconds later. Wait for that
// instead of trusting the app: only the server decides who is premium.
export async function waitForPremium(): Promise<boolean> {
  for (let i = 0; i < 12; i++) {
    const s = await api.get<Subscription>("/subscription");
    if (s.premium) return true;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}
