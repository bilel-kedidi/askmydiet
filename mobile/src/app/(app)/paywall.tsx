import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Platform } from "react-native";

import { api } from "@/api/client";
import { useSubscription } from "@/api/hooks";
import { LegalLinks } from "@/ui/LegalLinks";
import type { Subscription } from "@/api/types";
import { errorMessage } from "@/lib/forms";
import { coachMeter, estimateMeter, featureRows, leftToday } from "@/lib/plan";
import { buy, loadPlans, PurchaseCancelled, purchasesAvailable, restore, type Plan } from "@/purchases";
import { Button, Card, ErrorText, QueryState, Screen, Text } from "@/ui";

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
  const { t: tr } = useTranslation();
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
    if (ok) Alert.alert(tr("paywall.welcome"), tr("paywall.active"));
    else Alert.alert(tr("paywall.almost"), tr("paywall.stillConfirming"));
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
      if (!found) Alert.alert(tr("paywall.nothingToRestore"), tr("paywall.nothingToRestoreBody"));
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
            <Button title={tr("paywall.manage")} variant="secondary" onPress={() => void Linking.openURL(MANAGE_URL)} />
            <Button title={tr("common.done")} onPress={() => router.back()} />
          </>
        ) : (
          <>
            {(plans ?? []).map((p, i) => (
              <Button
                key={p.id}
                title={p.trial ? tr("paywall.priceTrial", { trial: p.trial, price: p.price, period: p.period }) : tr("paywall.price", { price: p.price, period: p.period })}
                variant={i === 0 ? "primary" : "secondary"}
                loading={busy === p.id}
                disabled={busy !== null}
                onPress={() => void purchase(p)}
              />
            ))}
            {plans && plans.length > 0 ? <Button title={tr("paywall.restore")} variant="secondary" loading={busy === "restore"} disabled={busy !== null} onPress={() => void doRestore()} /> : null}
            <Button title={tr("common.maybeLater")} variant="secondary" onPress={() => router.back()} />
          </>
        )
      }
    >
      <Text variant="title">{s?.premium ? tr("paywall.onPremium") : tr("paywall.goPremium")}</Text>
      <Text muted>{tr("paywall.intro")}</Text>
      <QueryState loading={sub.isPending} error={sub.error} onRetry={sub.refetch} />
      <ErrorText>{error}</ErrorText>
      <LegalLinks />

      {s ? (
        <>
          {!s.premium ? (
            <Card>
              <Text variant="caption">{tr("paywall.yourPlan")}</Text>
              <Text>{tr("paywall.coachMessages", { left: leftToday(coachMeter(s)) })}</Text>
              <Text>{tr("paywall.estimates", { left: leftToday(estimateMeter(s)) })}</Text>
            </Card>
          ) : null}

          {featureRows(s).map((f) => (
            <Card key={f.title}>
              <Text variant="heading">{f.title}</Text>
              <Text variant="caption">{tr("paywall.free", { value: f.free })}</Text>
              <Text style={{ fontWeight: "600" }}>{tr("paywall.premium", { value: f.premium })}</Text>
            </Card>
          ))}

          {!s.premium && plans && plans.length === 0 ? <Text variant="caption">{tr("paywall.unavailable")}</Text> : null}
          <Text variant="caption">{tr(Platform.OS === "ios" ? "paywall.legalIos" : "paywall.legalAndroid")}</Text>
        </>
      ) : null}
    </Screen>
  );
}
