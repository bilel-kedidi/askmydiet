import { useRouter } from "expo-router";
import { Alert, Switch } from "react-native";

import { useDeleteCoachHistory, useProfile, useUpdateAccount } from "@/api/hooks";
import { useAuth } from "@/stores/auth";
import { Button, Card, Row, Screen, Text } from "@/ui";

export default function Settings() {
  const router = useRouter();
  const { user, logout, deleteAccount, setUser } = useAuth();
  const updateAccount = useUpdateAccount();
  const deleteHistory = useDeleteCoachHistory();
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
      </Card>
      {p ? (
        <Card>
          <Text variant="heading">Goal</Text>
          <Text muted>{p.start_weight_kg} → {p.target_weight_kg} kg · {p.daily_calorie_target} kcal/day</Text>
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
      <Button title="Reminders" variant="secondary" onPress={() => router.push("/reminders")} />
      <Button title="Daily plan" variant="secondary" onPress={() => router.push("/plan")} />
      <Button title="Log out" variant="secondary" onPress={() => void logout()} />
      <Button title="Delete account" variant="danger" onPress={confirmDelete} />
    </Screen>
  );
}
