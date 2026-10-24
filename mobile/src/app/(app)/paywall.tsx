import { useRouter } from "expo-router";
import { Alert } from "react-native";

import { useSubscription } from "@/api/hooks";
import { coachMeter, estimateMeter, FEATURES, leftToday } from "@/lib/plan";
import { Button, Card, QueryState, Row, Screen, Text } from "@/ui";

// Stub: shows what each plan includes. Purchases are not connected yet (RevenueCat comes later).
export default function Paywall() {
  const router = useRouter();
  const sub = useSubscription();
  const s = sub.data;

  return (
    <Screen
      footer={
        s?.premium ? (
          <Button title="Done" onPress={() => router.back()} />
        ) : (
          <>
            <Button
              title="Start free trial"
              onPress={() => Alert.alert("Not available yet", "Purchases aren't connected in this version. Premium can be switched on for your account on the server for now.")}
            />
            <Button title="Maybe later" variant="secondary" onPress={() => router.back()} />
          </>
        )
      }
    >
      <Text variant="title">{s?.premium ? "You're on Premium" : "Go further with Premium"}</Text>
      <Text muted>Free keeps the basics. Premium adds the AI that does the work for you.</Text>
      <QueryState loading={sub.isPending} error={sub.error} onRetry={sub.refetch} />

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

          <Text variant="caption">Pricing will appear here once purchases are connected. You can cancel any time.</Text>
        </>
      ) : null}
    </Screen>
  );
}
