import { useState } from "react";
import { Alert, Switch } from "react-native";

import { useConnectHealth, useDisconnectHealth, useHealthStatus, useShareActivityWithCoach } from "@/api/hooks";
import { errorMessage } from "@/lib/forms";
import { getHealthProvider, healthUnavailableReason, type Availability } from "@/health";
import { useHealthSyncNow } from "@/health/useHealthSync";
import { Button, Card, ErrorText, QueryState, Row, Screen, Text } from "@/ui";
import { useEffect } from "react";

export default function HealthScreen() {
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
        setError(`No access was granted. You can allow it in ${provider.label} settings.`);
        return;
      }
      await connect.mutateAsync(provider.source);
      const summary = await syncNow(null);
      const nothing = !!summary && summary.weights.created + summary.workouts.created + summary.activity.created === 0;
      setMessage(
        summary
          ? `Synced: ${summary.weights.created} weights, ${summary.workouts.created} workouts, ${summary.activity.created} days of steps.${
              nothing && provider.source === "apple_health" ? " Nothing came through. Apple doesn't tell apps which types you allowed, so check Health > Sharing > Apps > Coach Diet." : ""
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
      setMessage(summary ? `Synced: ${summary.weights.created + summary.weights.updated} weights, ${summary.workouts.created + summary.workouts.updated} workouts, ${summary.activity.created + summary.activity.updated} days. ${summary.exported ? `${summary.exported} weigh-ins written to ${provider?.label}.` : ""}` : null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = () =>
    Alert.alert(`Disconnect ${provider?.label ?? "health data"}?`, "Everything imported from it is deleted from Coach Diet. What you logged yourself stays. You can also remove access in the health app's own settings.", [
      { text: "Cancel", style: "cancel" },
      { text: "Disconnect", style: "destructive", onPress: () => disconnect.mutate(undefined, { onSuccess: () => setMessage(null), onError: (e) => setError(errorMessage(e)) }) },
    ]);

  if (!provider) {
    return (
      <Screen>
        <Card><Text variant="heading">Health data</Text><Text muted>{healthUnavailableReason()}</Text></Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <QueryState loading={status.isPending} error={status.error} onRetry={status.refetch} />

      {s && !s.connected ? (
        <>
          <Card>
            <Text variant="heading">Connect {provider.label}</Text>
            <Text muted>Bring in your steps, workouts and weight so you don't have to log them twice, and save the weights you enter here back to {provider.label}.</Text>
            <Text variant="caption">You choose what to allow. Your health data is never used for advertising, and ads are turned off while you're connected.</Text>
          </Card>
          {availability === "unavailable" ? <Text muted>{provider.label} isn't available on this device.</Text> : null}
          {availability === "update_required" ? <Text muted>{provider.label} needs an update before it can be used.</Text> : null}
          <Button title={`Connect ${provider.label}`} onPress={onConnect} loading={busy} disabled={availability !== "available"} />
        </>
      ) : null}

      {s?.connected ? (
        <>
          <Card>
            <Text variant="heading">Connected to {provider.label}</Text>
            <Text muted>{s.last_synced_at ? `Last synced ${new Date(s.last_synced_at).toLocaleString()}` : "Not synced yet"}</Text>
            <Button title="Sync now" variant="secondary" onPress={onSync} loading={busy} />
          </Card>
          <Card>
            <Row>
              <Text style={{ flex: 1 }}>Share activity with the coach</Text>
              <Switch value={s.share_activity_with_coach} accessibilityLabel="Share activity with the coach" onValueChange={(v) => share.mutate(v)} />
            </Row>
            <Text variant="caption">Lets the coach see your recent steps and workouts. This data is sent to the AI provider that writes the replies. Off by default.</Text>
          </Card>
          <Card>
            <Text variant="caption">Steps and workouts never change your calorie target on their own. About once a month the app may suggest a new activity level, and you decide.</Text>
          </Card>
          <Button title={`Open ${provider.label} settings`} variant="secondary" onPress={() => provider.openSettings()} />
          <Button title="Disconnect" variant="danger" onPress={onDisconnect} />
        </>
      ) : null}

      {message ? <Text variant="caption">{message}</Text> : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
