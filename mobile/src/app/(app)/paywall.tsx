import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, Platform } from "react-native";

import { api } from "@/api/client";
import { useSubscription } from "@/api/hooks";
import type { Subscription } from "@/api/types";
import { errorMessage } from "@/lib/forms";
import { coachMeter, estimateMeter, FEATURES, leftToday } from "@/lib/plan";
import { buy, loadPlans, PurchaseCancelled, purchasesAvailable, restore, type Plan } from "@/purchases";
import { Button, Card, ErrorText, QueryState, Row, Screen, Text } from "@/ui";

const MANAGE_URL = Platform.OS === "ios" ? "https://apps.apple.com/account/subscriptions" : "https://play.google.com/store/account/subscriptions";

// The store confirms the purchase to our server through RevenueCat's webhook, a few seconds later. Wait for that
// instead of trusting the app: only the server decides who is premium.
async function waitForPremium(): Promise<boolean> {
  for (let i = 0; i < 12; i++) {
    const s = await api.get<Subscription>("/subscription");
    if (s.premium) return true;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

export default function Paywall() {
  const router = useRouter();
  const qc = useQueryClient();
  const sub = useSubscription();
  const s = sub.data;
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!purchasesAvailable()) return setPlans([]);
    loadPlans().then(setPlans).catch(() => setPlans([]));
  }, []);

  const finish = async (ok: boolean) => {
    await qc.invalidateQueries();
    if (ok) Alert.alert("Welcome to Premium", "Your plan is active.");
    else Alert.alert("Almost there", "Your purchase went through but is still being confirmed. It will show up in a minute; if not, tap Restore purchases.");
  };

  const purchase = async (plan: Plan) => {
    setError(null);
    setBusy(plan.id);
    try {
      await buy(plan);
      await finish(await waitForPremium());
    } catch (e) {
      if (!(e instanceof PurchaseCancelled)) setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async () => {
    setError(null);
    setBusy("restore");
    try {
      const found = await restore();
      if (!found) Alert.alert("Nothing to restore", "We couldn't find an active subscription for this store account.");
      else await finish(await waitForPremium());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen
      footer={
        s?.premium ? (
          <>
            <Button title="Manage subscription" variant="secondary" onPress={() => void Linking.openURL(MANAGE_URL)} />
            <Button title="Done" onPress={() => router.back()} />
          </>
        ) : (
          <>
            {(plans ?? []).map((p, i) => (
              <Button
                key={p.id}
                title={`${p.trial ? `${p.trial}, then ` : ""}${p.price} / ${p.period}`}
                variant={i === 0 ? "primary" : "secondary"}
                loading={busy === p.id}
                disabled={busy !== null}
                onPress={() => void purchase(p)}
              />
            ))}
            {plans && plans.length > 0 ? <Button title="Restore purchases" variant="secondary" loading={busy === "restore"} disabled={busy !== null} onPress={() => void doRestore()} /> : null}
            <Button title="Maybe later" variant="secondary" onPress={() => router.back()} />
          </>
        )
      }
    >
      <Text variant="title">{s?.premium ? "You're on Premium" : "Go further with Premium"}</Text>
      <Text muted>Free keeps the basics. Premium adds the AI that does the work for you.</Text>
      <QueryState loading={sub.isPending} error={sub.error} onRetry={sub.refetch} />
      <ErrorText>{error}</ErrorText>

      {s ? (
        <>
          {!s.premium ? (
            <Card>
              <Text variant="caption">Your plan today (Free)</Text>
              <Text>Coach messages: {leftToday(coachMeter(s))}</Text>
              <Text>Calorie estimates: {leftToday(estimateMeter(s))}</Text>
            </Card>
          ) : null}

          {FEATURES.map((f) => (
            <Card key={f.title}>
              <Text variant="heading">{f.title}</Text>
              <Row>
                <Text variant="caption">Free: {f.free || (f.title.includes("coach") ? `${s.limits.coach_messages_per_day} a day` : `${s.limits.estimates_per_day} a day`)}</Text>
                <Text style={{ fontWeight: "600" }}>Premium: {f.premium(s.premium_limits)}</Text>
              </Row>
            </Card>
          ))}

          {!s.premium && plans && plans.length === 0 ? <Text variant="caption">Purchases aren't available in this version of the app.</Text> : null}
          <Text variant="caption">
            Payment is charged to your {Platform.OS === "ios" ? "Apple ID" : "Google Play"} account. The subscription renews automatically unless cancelled at least 24 hours before the end of the period. Manage or cancel it in your store account settings.
          </Text>
        </>
      ) : null}
    </Screen>
  );
}
