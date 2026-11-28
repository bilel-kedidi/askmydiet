import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";

import { useChallenges, useStartChallenge, useStopChallenge } from "@/api/hooks";
import type { ChallengeKey } from "@/api/types";
import { formatDay, toISODate } from "@/lib/dates";
import { errorMessage } from "@/lib/forms";
import { selectUnits, useAuth } from "@/stores/auth";
import { formatVolume } from "@/lib/units";
import { Button, Card, ErrorText, ProgressBar, QueryState, Row, Screen, Text, spacing } from "@/ui";
import { ChallengeBadge, DayGrid } from "@/ui/ChallengeParts";

export default function Challenges() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const units = useAuth(selectUnits);
  const board = useChallenges();
  const start = useStartChallenge();
  const stop = useStopChallenge();
  const [error, setError] = useState<string | null>(null);
  const today = toISODate();
  const b = board.data;
  const a = b?.active;
  const wonToday = b && !a && b.completed[0]?.completed_on === today ? b.completed[0] : null;

  const begin = (key: ChallengeKey) => {
    setError(null);
    start.mutate(key, { onError: (e) => setError(errorMessage(e)) });
  };
  const confirmStop = (id: string) =>
    Alert.alert(tr("challenges.stopTitle"), tr("challenges.stopBody"), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("challenges.stop"), style: "destructive", onPress: () => stop.mutate(id, { onError: (e) => setError(errorMessage(e)) }) },
    ]);

  return (
    <Screen>
      <QueryState loading={board.isPending} error={board.error} onRetry={board.refetch} />

      {b && !b.available ? <Card><Text muted>{tr("challenges.paused")}</Text></Card> : null}

      {wonToday ? (
        <Card>
          <View style={{ alignItems: "center", gap: spacing.sm }}>
            <ChallengeBadge id={wonToday.key} size={72} />
            <Text variant="title">{tr("challenges.won")}</Text>
            <Text muted>{tr(`challenges.name.${wonToday.key}`)}</Text>
          </View>
        </Card>
      ) : null}

      {a ? (
        <>
          <Card>
            <Row style={{ justifyContent: "flex-start", gap: spacing.md }}>
              <ChallengeBadge id={a.key} />
              <View style={{ flex: 1 }}>
                <Text variant="heading">{tr(`challenges.name.${a.key}`)}</Text>
                <Text muted>{tr(`challenges.rule.${a.key}`, { amount: a.key === "water" ? formatVolume(a.threshold ?? 0, units) : (a.threshold ?? 0).toLocaleString() })}</Text>
              </View>
            </Row>
            <Text style={{ fontSize: 28, fontWeight: "700" }}>{tr("challenges.progress", { done: a.done_days, goal: a.goal })}</Text>
            <ProgressBar value={a.done_days} max={a.goal} />
            <DayGrid days={a.days} today={today} />
            <Text style={{ fontWeight: "700" }}>{tr(a.today_done ? "challenges.todayDone" : "challenges.todayOpen")}</Text>
            <Text muted>{tr("challenges.daysLeft", { count: a.days_left })}</Text>
            <Text muted>{tr(a.reachable ? "challenges.noReset" : "challenges.outOfReach")}</Text>
          </Card>
          <Button title={tr("challenges.stop")} variant="secondary" onPress={() => confirmStop(a.id)} loading={stop.isPending} />
        </>
      ) : null}

      {b?.available && !a ? (
        <>
          <Text muted>{tr("challenges.intro")}</Text>
          {b.catalog.map((c) => (
            <Card key={c.key}>
              <Row style={{ justifyContent: "flex-start", gap: spacing.md }}>
                <ChallengeBadge id={c.key} />
                <View style={{ flex: 1 }}>
                  <Text variant="heading">{tr(`challenges.name.${c.key}`)}</Text>
                  <Text muted>{tr("challenges.target", { goal: c.goal, length: c.length })}</Text>
                </View>
              </Row>
              {c.needs_health
                ? <Button title={tr("steps.connectBtn")} variant="secondary" onPress={() => router.push("/health")} />
                : <Button title={tr("challenges.start")} onPress={() => begin(c.key)} disabled={start.isPending} />}
            </Card>
          ))}
        </>
      ) : null}
      <ErrorText>{error}</ErrorText>

      {b && b.completed.length > 0 ? (
        <>
          <Text variant="heading">{tr("challenges.badges")}</Text>
          {b.completed.map((c, i) => (
            <Card key={`${c.key}-${c.completed_on}-${i}`}>
              <Row style={{ justifyContent: "flex-start", gap: spacing.md }}>
                <ChallengeBadge id={c.key} size={36} />
                <Text style={{ flex: 1 }}>{tr(`challenges.name.${c.key}`)}</Text>
                <Text variant="caption">{formatDay(c.completed_on, today)}</Text>
              </Row>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
