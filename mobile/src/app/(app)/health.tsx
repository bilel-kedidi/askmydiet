import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Switch } from "react-native";

import { useConnectHealth, useDisconnectHealth, useHealthStatus, useShareActivityWithCoach } from "@/api/hooks";
import { errorMessage } from "@/lib/forms";
import { getHealthProvider, healthUnavailableReason, type Availability } from "@/health";
import { useHealthSyncNow } from "@/health/useHealthSync";
import { Button, Card, ErrorText, QueryState, Row, Screen, Text } from "@/ui";
import { useEffect } from "react";
import { useRouter } from "expo-router";

export default function HealthScreen() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const provider = getHealthProvider();
  const status = useHealthStatus();
  const connect = useConnectHealth();
  const disconnect = useDisconnectHealth();
  const share = useShareActivityWithCoach();
  const syncNow = useHealthSyncNow();

  const [availability, setAvailability] = useState<Availability | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void provider?.availability().then(setAvailability).catch(() => setAvailability("unavailable"));
  }, [provider]);

  const s = status.data;

  const onConnect = async () => {
    if (!provider) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (!(await provider.requestPermissions())) {
        setError(tr("health.noAccess", { label: provider.label }));
        return;
      }
      await connect.mutateAsync(provider.source);
      const summary = await syncNow(null);
      const nothing = !!summary && summary.weights.created + summary.workouts.created + summary.activity.created === 0;
      setMessage(
        summary
          ? `${tr("health.synced", { weights: summary.weights.created, workouts: summary.workouts.created, days: summary.activity.created })}${
              nothing && provider.source === "apple_health" ? ` ${tr("health.appleHint")}` : ""
            }`
          : null,
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onSync = async () => {
    setBusy(true);
    setError(null);
    try {
      const summary = await syncNow(s?.last_synced_at);
      setMessage(summary ? `${tr("health.syncedLine", { weights: summary.weights.created + summary.weights.updated, workouts: summary.workouts.created + summary.workouts.updated, days: summary.activity.created + summary.activity.updated })} ${summary.exported ? tr("health.exported", { n: summary.exported, label: provider?.label }) : ""}` : null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = () =>
    Alert.alert(provider ? tr("health.disconnectTitle", { label: provider.label }) : tr("health.disconnectTitleGeneric"), tr("health.disconnectBody"), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("health.disconnect"), style: "destructive", onPress: () => disconnect.mutate(undefined, { onSuccess: () => setMessage(null), onError: (e) => setError(errorMessage(e)) }) },
    ]);

  if (!provider) {
    return (
      <Screen>
        <Card><Text variant="heading">{tr("health.title")}</Text><Text muted>{healthUnavailableReason()}</Text></Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <QueryState loading={status.isPending} error={status.error} onRetry={status.refetch} />

      {s && !s.connected ? (
        <>
          <Card>
            <Text variant="heading">{tr("health.connectTitle", { label: provider.label })}</Text>
            <Text muted>{tr("health.connectBody", { label: provider.label })}</Text>
            <Text variant="caption">{tr("health.connectNote")}</Text>
          </Card>
          {availability === "unavailable" ? <Text muted>{tr("health.unavailable", { label: provider.label })}</Text> : null}
          {availability === "update_required" ? <Text muted>{tr("health.updateRequired", { label: provider.label })}</Text> : null}
          <Button title={tr("health.connectBtn", { label: provider.label })} onPress={onConnect} loading={busy} disabled={availability !== "available"} />
        </>
      ) : null}

      {s?.connected ? (
        <>
          <Button title={tr("steps.open")} onPress={() => router.push("/steps")} />
          <Card>
            <Text variant="heading">{tr("health.connectedTo", { label: provider.label })}</Text>
            <Text muted>{s.last_synced_at ? tr("health.lastSynced", { date: new Date(s.last_synced_at).toLocaleString() }) : tr("health.notSynced")}</Text>
            <Button title={tr("health.syncNow")} variant="secondary" onPress={onSync} loading={busy} />
          </Card>
          <Card>
            <Row>
              <Text style={{ flex: 1 }}>{tr("health.share")}</Text>
              <Switch value={s.share_activity_with_coach} accessibilityLabel={tr("health.share")} onValueChange={(v) => share.mutate(v)} />
            </Row>
            <Text variant="caption">{tr("health.shareNote")}</Text>
          </Card>
          <Card>
            <Text variant="caption">{tr("health.nudgeNote")}</Text>
          </Card>
          <Button title={tr("health.openSettings", { label: provider.label })} variant="secondary" onPress={() => provider.openSettings()} />
          <Button title={tr("health.disconnect")} variant="danger" onPress={onDisconnect} />
        </>
      ) : null}

      {message ? <Text variant="caption">{message}</Text> : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
