import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Alert, Pressable, Share, Switch, View } from "react-native";

import { api } from "@/api/client";

import { useCoachLink, useDeleteCoachHistory, useLeaveCoach, useProfile, useSubscription, useUpdateAccount } from "@/api/hooks";
import { coachMeter, estimateMeter, leftToday } from "@/lib/plan";
import { describeGoal } from "@/lib/goal";
import { formatHeight, formatWeight } from "@/lib/units";
import { useAppearance } from "@/stores/appearance";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, Card, Row, Screen, Segmented, Text, TextField, spacing, useTheme } from "@/ui";
import type { UnitSystem } from "@/api/types";
import { LegalLinks } from "@/ui/LegalLinks";

type IconName = keyof typeof Ionicons.glyphMap;

/** A tappable list row: icon, label and a chevron, so it reads as navigation rather than as an action button. */
function NavRow({ icon, label, onPress, last, loading }: { icon: IconName; label: string; onPress: () => void; last?: boolean; loading?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, opacity: pressed ? 0.6 : 1, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border })}
    >
      <Ionicons name={icon} size={22} color={t.primary as string} />
      <Text style={{ flex: 1, fontWeight: "600" }}>{label}</Text>
      {loading ? <ActivityIndicator /> : <Ionicons name="chevron-forward" size={18} color={t.muted as string} />}
    </Pressable>
  );
}

function DeleteAccountButton({ title, onPress }: { title: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => ({ borderRadius: 999, borderWidth: 1.5, borderColor: t.danger, paddingVertical: 14, alignItems: "center", opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: t.danger, fontWeight: "700" }}>{title}</Text>
    </Pressable>
  );
}

/** The account name with a pencil: tap it to rename in place. */
function NameEditor({ name, onSave, saving }: { name: string; onSave: (name: string) => void; saving: boolean }) {
  const { t: tr } = useTranslation();
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const trimmed = draft.trim();

  if (!editing) {
    return (
      <Row>
        <Text variant="heading" style={{ flex: 1 }}>{name}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("common.editName")} hitSlop={12} onPress={() => { setDraft(name); setEditing(true); }}>
          <Ionicons name="create-outline" size={22} color={theme.primary} />
        </Pressable>
      </Row>
    );
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField label={tr("common.name")} value={draft} onChangeText={setDraft} autoCapitalize="words" autoFocus maxLength={60} returnKeyType="done" onSubmitEditing={() => trimmed && (onSave(trimmed), setEditing(false))} />
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}><Button variant="secondary" title={tr("common.cancel")} onPress={() => setEditing(false)} /></View>
        <View style={{ flex: 1 }}><Button title={tr("common.save")} loading={saving} disabled={!trimmed || trimmed === name} onPress={() => { onSave(trimmed); setEditing(false); }} /></View>
      </View>
    </View>
  );
}

export default function Settings() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { user, logout, deleteAccount, setUser } = useAuth();
  const updateAccount = useUpdateAccount();
  const deleteHistory = useDeleteCoachHistory();
  const units = useAuth(selectUnits);
  const sub = useSubscription().data;
  const recipeCatalog = sub?.features.recipe_catalog === true;
  const { data: p } = useProfile();
  const coachLink = useCoachLink().data;
  const leaveCoach = useLeaveCoach();
  const appearance = useAppearance();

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
        <NameEditor name={user?.name ?? tr("screens.settings.account")} saving={updateAccount.isPending} onSave={(name) => updateAccount.mutate({ name }, { onSuccess: setUser })} />
        <Text muted>{user?.email}</Text>
        <Segmented<UnitSystem> label={tr("onboarding.units")} value={units} onChange={(v) => updateAccount.mutate({ unit_system: v }, { onSuccess: setUser })} options={[{ value: "metric", label: tr("onboarding.metric") }, { value: "imperial", label: tr("onboarding.us") }]} />
        <Row>
          <Ionicons name="moon-outline" size={22} color={theme.primary} />
          <Text style={{ flex: 1, fontWeight: "600" }}>{tr("common.darkMode")}</Text>
          <Switch value={appearance.mode === "dark"} accessibilityLabel={tr("common.darkMode")} onValueChange={(on) => appearance.setMode(on ? "dark" : "light")} />
        </Row>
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
          {sub.sponsored_by ? <Text variant="caption">{sub.sponsored_until ? tr("coachLink.sponsoredUntil", { name: sub.sponsored_by, date: new Date(sub.sponsored_until).toLocaleDateString() }) : tr("coachLink.sponsored", { name: sub.sponsored_by })}</Text> : null}
          {sub.sponsor_expired_by ? <Text variant="caption" style={{ color: theme.danger }}>{tr("coachLink.sponsorExpired", { name: sub.sponsor_expired_by })}</Text> : null}
          <Button title={sub.premium ? tr("screens.settings.managePlan") : tr("screens.settings.seePremium")} variant="secondary" onPress={() => router.push("/paywall")} />
          {coachLink && !coachLink.nutritionist ? <NavRow icon="qr-code-outline" label={tr("coachLink.scanRow")} last onPress={() => router.push("/join")} /> : null}
        </Card>
      ) : null}
      {coachLink?.nutritionist ? (
        <Card>
          <Text variant="heading">{tr("coachLink.title")}</Text>
          <Text>{tr("coachLink.linked", { name: coachLink.nutritionist.name })}</Text>
          <Text variant="caption">{tr("coachLink.sees", { name: coachLink.nutritionist.name })}</Text>
          <Button title={tr("coachLink.leave")} variant="secondary" onPress={() => confirmLeave(coachLink.nutritionist!.name)} />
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
      <Card>
        <Text variant="heading">{tr("screens.settings.tools")}</Text>
        <NavRow icon="heart-outline" label={tr("screens.settings.health")} onPress={() => router.push("/health")} />
        <NavRow icon="restaurant-outline" label={tr("recipes.title")} onPress={() => router.push("/recipes")} />
        {recipeCatalog ? <NavRow icon="sparkles-outline" label={tr("recipeCatalog.title")} onPress={() => router.push("/recipe-catalog")} /> : null}
        <NavRow icon="notifications-outline" label={tr("screens.settings.reminders")} onPress={() => router.push("/reminders")} />
        <NavRow icon="calendar-outline" label={tr("screens.settings.dailyPlan")} onPress={() => router.push("/plan")} last />
      </Card>
      <Card>
        <Text variant="heading">{tr("screens.settings.account")}</Text>
        <NavRow icon="download-outline" label={tr("screens.settings.exportData")} onPress={() => void exportData()} loading={exporting} />
        <Text variant="caption">{tr("screens.settings.exportHint")}</Text>
        <NavRow icon="log-out-outline" label={tr("screens.settings.logOut")} onPress={() => void logout()} last />
      </Card>
      <DeleteAccountButton title={tr("screens.settings.deleteAccount")} onPress={confirmDelete} />
      <LegalLinks color={theme.text} />
    </Screen>
  );
}
