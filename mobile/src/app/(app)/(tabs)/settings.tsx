import { useRouter } from "expo-router";
import { Alert, Switch } from "react-native";

import { useDeleteCoachHistory, useProfile, useSubscription, useUpdateAccount } from "@/api/hooks";
import { coachMeter, estimateMeter, leftToday } from "@/lib/plan";
import { describeGoal } from "@/lib/goal";
import { formatHeight, formatWeight } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, Card, Row, Screen, Segmented, Text } from "@/ui";
import type { UnitSystem } from "@/api/types";

export default function Settings() {
  const router = useRouter();
  const { user, logout, deleteAccount, setUser } = useAuth();
  const updateAccount = useUpdateAccount();
  const deleteHistory = useDeleteCoachHistory();
  const units = useAuth(selectUnits);
  const sub = useSubscription().data;
  const { data: p } = useProfile();

  const confirmDelete = () =>
    Alert.alert("Delete account?", "This permanently deletes your account and all your data. It can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete everything", style: "destructive", onPress: () => void deleteAccount().catch(() => Alert.alert("Couldn't delete account", "Please try again.")) },
    ]);

  const confirmClearChat = () =>
    Alert.alert("Delete coach chat?", "This permanently deletes your whole conversation with the coach.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete chat", style: "destructive", onPress: () => deleteHistory.mutate(undefined, { onError: () => Alert.alert("Couldn't delete chat", "Please try again.") }) },
    ]);

  return (
    <Screen>
      <Card>
        <Text variant="heading">{user?.name ?? "Account"}</Text>
        <Text muted>{user?.email}</Text>
        <Segmented<UnitSystem> label="Units" value={units} onChange={(v) => updateAccount.mutate({ unit_system: v }, { onSuccess: setUser })} options={[{ value: "metric", label: "Metric (cm, kg)" }, { value: "imperial", label: "US (ft, lb)" }]} />
      </Card>
      {sub ? (
        <Card>
          <Row>
            <Text variant="heading">{sub.premium ? "Premium" : "Free plan"}</Text>
            {sub.premium && sub.expires_at ? <Text variant="caption">until {new Date(sub.expires_at).toLocaleDateString()}</Text> : null}
          </Row>
          {!sub.premium ? (
            <>
              <Text variant="caption">Coach messages: {leftToday(coachMeter(sub))}</Text>
              <Text variant="caption">Calorie estimates: {leftToday(estimateMeter(sub))}</Text>
            </>
          ) : null}
          <Button title={sub.premium ? "Manage plan" : "See Premium"} variant="secondary" onPress={() => router.push("/paywall")} />
        </Card>
      ) : null}
      {p ? (
        <Card>
          <Text variant="heading">Goal</Text>
          <Text muted>{describeGoal(p.goal_type, formatWeight(p.start_weight_kg, units), formatWeight(p.target_weight_kg, units))} · {p.daily_calorie_target} kcal/day</Text>
          <Text variant="caption">Height {formatHeight(p.height_cm, units)}</Text>
          <Button title="Edit goal & profile" variant="secondary" onPress={() => router.push({ pathname: "/onboarding", params: { edit: "1" } })} />
        </Card>
      ) : null}
      <Card>
        <Row>
          <Text style={{ flex: 1 }}>Coach check-ins</Text>
          <Switch
            value={user?.coach_checkins_enabled ?? true}
            accessibilityLabel="Coach check-ins"
            onValueChange={(v) => updateAccount.mutate({ coach_checkins_enabled: v }, { onSuccess: setUser })}
          />
        </Row>
        <Text variant="caption">A short message after a missed day and a weekly recap.</Text>
        <Button title="Delete coach chat history" variant="secondary" onPress={confirmClearChat} />
      </Card>
      <Button title="Health data" variant="secondary" onPress={() => router.push("/health")} />
      <Button title="Reminders" variant="secondary" onPress={() => router.push("/reminders")} />
      <Button title="Daily plan" variant="secondary" onPress={() => router.push("/plan")} />
      <Button title="Log out" variant="secondary" onPress={() => void logout()} />
      <Button title="Delete account" variant="danger" onPress={confirmDelete} />
    </Screen>
  );
}
