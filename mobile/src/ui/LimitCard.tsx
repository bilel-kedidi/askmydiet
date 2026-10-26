import { useRouter } from "expo-router";
import { View } from "react-native";

import { t as tr } from "@/i18n";
import { Button, Text, spacing, useTheme } from "@/ui";

/** "6 h" / "45 min" until a limit lifts; undefined when the server didn't say. */
export function resetsIn(seconds?: number): string {
  if (seconds === undefined) return tr("forms.limit.resetsTomorrow");
  const minutes = Math.max(1, Math.round(seconds / 60));
  const time = minutes >= 60 ? tr("forms.limit.hours", { n: Math.round(minutes / 60) }) : tr("forms.limit.minutes", { n: minutes });
  return tr("forms.limit.resetsIn", { time });
}

/**
 * Shown when a daily limit is used up: says which one, when it resets and, on the free plan, what Premium gives.
 * `premiumLimit` is the daily amount on Premium (from the subscription), left out of the text while it isn't loaded.
 */
export function LimitCard({ kind, upgrade, retryAfter, premiumLimit }: { kind: "coach" | "estimate"; upgrade: boolean; retryAfter?: number; premiumLimit?: number }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <View accessibilityRole="alert" style={{ gap: spacing.sm, padding: spacing.md, borderRadius: 14, borderWidth: 1, borderColor: t.border, backgroundColor: t.card }}>
      <Text style={{ fontWeight: "700" }}>{tr(`forms.limit.${kind}Title`)}</Text>
      <Text variant="caption">{resetsIn(retryAfter)}</Text>
      {upgrade && premiumLimit ? <Text variant="caption">{tr(`forms.limit.${kind}Body`, { n: premiumLimit })}</Text> : null}
      {upgrade ? <Button title={tr(kind === "coach" ? "forms.coach.seePremium" : "forms.addMeal.seePremium")} onPress={() => router.push("/paywall")} /> : null}
    </View>
  );
}
