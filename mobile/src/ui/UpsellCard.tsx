import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Dashboard, Subscription } from "@/api/types";
import { upsellMoment } from "@/lib/upsell";
import { Button, ButtonRow, Card, Text } from "@/ui";

const STORE_KEY = "dismissed_upsells";

async function readDismissed(): Promise<Set<string>> {
  try {
    return new Set(JSON.parse((await SecureStore.getItemAsync(STORE_KEY)) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/** A one-off Premium pitch at a good moment (streak badge, share of the goal reached). Remembers what was dismissed. */
export function UpsellCard({ dashboard, subscription }: { dashboard: Dashboard; subscription: Subscription | undefined }) {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const [dismissed, setDismissed] = useState<Set<string> | null>(null);
  useEffect(() => { void readDismissed().then(setDismissed); }, []);

  const moment = dismissed ? upsellMoment(dashboard, subscription, dismissed) : null;
  if (!moment || !subscription) return null;

  const dismiss = () => {
    const next = new Set(dismissed).add(moment.key);
    setDismissed(next);
    SecureStore.setItemAsync(STORE_KEY, JSON.stringify([...next])).catch(() => {});
  };

  return (
    <Card>
      <Text variant="heading">{moment.kind === "streak" ? tr("screens.upsell.streakTitle", { days: tr("screens.today.streakDays", { count: moment.days }) }) : tr("screens.upsell.progressTitle", { pct: moment.pct })}</Text>
      <Text muted>{tr("screens.upsell.body", { n: subscription.premium_limits.estimates_per_day })}</Text>
      <ButtonRow>
        <Button title={tr("screens.upsell.cta")} onPress={() => { dismiss(); router.push("/paywall"); }} />
        <Button title={tr("common.notNow")} variant="secondary" onPress={dismiss} />
      </ButtonRow>
    </Card>
  );
}
