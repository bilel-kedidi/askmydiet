import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Share, Switch } from "react-native";

import { api } from "@/api/client";

import { useCoachLink, useDeleteCoachHistory, useLeaveCoach, useProfile, useSubscription, useUpdateAccount } from "@/api/hooks";
import { coachMeter, estimateMeter, leftToday } from "@/lib/plan";
import { describeGoal } from "@/lib/goal";
import { formatHeight, formatWeight } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, Card, Row, Screen, Segmented, Text } from "@/ui";
import type { UnitSystem } from "@/api/types";
import { LegalLinks } from "@/ui/LegalLinks";

export default function Settings() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const { user, logout, deleteAccount, setUser } = useAuth();
  const updateAccount = useUpdateAccount();
  const deleteHistory = useDeleteCoachHistory();
  const units = useAuth(selectUnits);
  const sub = useSubscription().data;
  const { data: p } = useProfile();
  const coachLink = useCoachLink().data;
  const leaveCoach = useLeaveCoach();

  const [exporting, setExporting] = useState(false);
  const exportData = async () => {
    setExporting(true);
    try {
      const data = await api.get<unknown>("/account/export");
      await Share.share({ title: "askmydiet-export.json", message: JSON.stringify(data, null, 2) });
    } catch {
      Alert.alert(tr("screens.settings.cantExport"), tr("screens.tryAgain"));
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(tr("screens.settings.deleteAccountTitle"), tr("screens.settings.deleteAccountBody"), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("screens.settings.deleteEverything"), style: "destructive", onPress: () => void deleteAccount().catch(() => Alert.alert(tr("screens.settings.cantDeleteAccount"), tr("screens.tryAgain"))) },
    ]);

  const confirmLeave = (name: string) =>
    Alert.alert(tr("coachLink.leaveTitle"), tr("coachLink.leaveBody", { name }), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("coachLink.leave"), style: "destructive", onPress: () => leaveCoach.mutate(undefined, { onError: () => Alert.alert(tr("screens.tryAgain")) }) },
    ]);

  const confirmClearChat = () =>
    Alert.alert(tr("screens.settings.deleteChatTitle"), tr("screens.settings.deleteChatBody"), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("screens.settings.deleteChatBtn"), style: "destructive", onPress: () => deleteHistory.mutate(undefined, { onError: () => Alert.alert(tr("screens.settings.cantDeleteChat"), tr("screens.tryAgain")) }) },
    ]);

  return (
    <Screen>
      <Card>
        <Text variant="heading">{user?.name ?? tr("screens.settings.account")}</Text>
        <Text muted>{user?.email}</Text>
        <Segmented<UnitSystem> label={tr("onboarding.units")} value={units} onChange={(v) => updateAccount.mutate({ unit_system: v }, { onSuccess: setUser })} options={[{ value: "metric", label: tr("onboarding.metric") }, { value: "imperial", label: tr("onboarding.us") }]} />
      </Card>
      {sub ? (
        <Card>
          <Row>
            <Text variant="heading">{sub.premium ? tr("screens.settings.premium") : tr("screens.settings.freePlan")}</Text>
            {sub.premium && sub.expires_at ? <Text variant="caption">{tr("screens.settings.until", { date: new Date(sub.expires_at).toLocaleDateString() })}</Text> : null}
          </Row>
          {!sub.premium ? (
            <>
              <Text variant="caption">{tr("screens.settings.coachMessages", { left: leftToday(coachMeter(sub)) })}</Text>
              <Text variant="caption">{tr("screens.settings.estimates", { left: leftToday(estimateMeter(sub)) })}</Text>
            </>
          ) : null}
          {sub.sponsored_by ? <Text variant="caption">{tr("coachLink.sponsored", { name: sub.sponsored_by })}</Text> : null}
          <Button title={sub.premium ? tr("screens.settings.managePlan") : tr("screens.settings.seePremium")} variant="secondary" onPress={() => router.push("/paywall")} />
        </Card>
      ) : null}
      {coachLink ? (
        <Card>
          <Text variant="heading">{tr("coachLink.title")}</Text>
          {coachLink.nutritionist ? (
            <>
              <Text>{tr("coachLink.linked", { name: coachLink.nutritionist.name })}</Text>
              <Text variant="caption">{tr("coachLink.sees", { name: coachLink.nutritionist.name })}</Text>
              <Button title={tr("coachLink.leave")} variant="secondary" onPress={() => confirmLeave(coachLink.nutritionist!.name)} />
            </>
          ) : (
            <Button title={tr("coachLink.joinButton")} variant="secondary" onPress={() => router.push("/join")} />
          )}
        </Card>
      ) : null}
      {p ? (
        <Card>
          <Text variant="heading">{tr("screens.settings.goal")}</Text>
          <Text muted>{describeGoal(p.goal_type, formatWeight(p.start_weight_kg, units), formatWeight(p.target_weight_kg, units))} · {tr("screens.settings.kcalPerDay", { n: p.daily_calorie_target })}</Text>
          <Text variant="caption">{tr("screens.settings.height", { value: formatHeight(p.height_cm, units) })}</Text>
          <Button title={tr("screens.settings.editGoal")} variant="secondary" onPress={() => router.push({ pathname: "/onboarding", params: { edit: "1" } })} />
        </Card>
      ) : null}
      <Card>
        <Row>
          <Text style={{ flex: 1 }}>{tr("screens.settings.checkins")}</Text>
          <Switch
            value={user?.coach_checkins_enabled ?? true}
            accessibilityLabel={tr("screens.settings.checkins")}
            onValueChange={(v) => updateAccount.mutate({ coach_checkins_enabled: v }, { onSuccess: setUser })}
          />
        </Row>
        <Text variant="caption">{tr("screens.settings.checkinsHint")}</Text>
        <Button title={tr("screens.settings.deleteChatHistory")} variant="secondary" onPress={confirmClearChat} />
      </Card>
      <Button title={tr("screens.settings.health")} variant="secondary" onPress={() => router.push("/health")} />
      <Button title={tr("recipes.title")} variant="secondary" onPress={() => router.push("/recipes")} />
      <Button title={tr("screens.settings.reminders")} variant="secondary" onPress={() => router.push("/reminders")} />
      <Button title={tr("screens.settings.dailyPlan")} variant="secondary" onPress={() => router.push("/plan")} />
      <LegalLinks />
      <Button title={tr("screens.settings.logOut")} variant="secondary" onPress={() => void logout()} />
      <Button title={tr("screens.settings.exportData")} variant="secondary" onPress={() => void exportData()} loading={exporting} />
      <Text variant="caption">{tr("screens.settings.exportHint")}</Text>
      <Button title={tr("screens.settings.deleteAccount")} variant="danger" onPress={confirmDelete} />
    </Screen>
  );
}
