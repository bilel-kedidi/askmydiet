import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { useSteps, useUpdateProfile } from "@/api/hooks";
import { errorMessage, parseNumber } from "@/lib/forms";
import { Button, Card, ErrorText, ProgressBar, QueryState, Row, Screen, Text, TextField } from "@/ui";
import { StepsChart } from "@/ui/StepsChart";

export const MIN_STEP_GOAL = 1000;
export const MAX_STEP_GOAL = 50_000;

export default function Steps() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const steps = useSteps();
  const update = useUpdateProfile();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const s = steps.data;
  const num = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString());

  const save = () => {
    const goal = parseNumber(draft ?? "");
    if (goal === undefined || !Number.isInteger(goal) || goal < MIN_STEP_GOAL || goal > MAX_STEP_GOAL) {
      setError(tr("steps.goalRange", { min: num(MIN_STEP_GOAL), max: num(MAX_STEP_GOAL) }));
      return;
    }
    setError(null);
    update.mutate({ daily_step_target: goal }, { onSuccess: () => setDraft(null), onError: (e) => setError(errorMessage(e)) });
  };

  return (
    <Screen>
      <QueryState loading={steps.isPending} error={steps.error} onRetry={steps.refetch} />

      {s && !s.connected ? (
        <Card>
          <Text variant="heading">{tr("steps.connectTitle")}</Text>
          <Text muted>{tr("steps.connectBody")}</Text>
          <Button title={tr("steps.connectBtn")} onPress={() => router.push("/health")} />
        </Card>
      ) : null}

      {s?.connected ? (
        <>
          <Card>
            <Text variant="caption">{tr("steps.today")}</Text>
            <Text style={{ fontSize: 40, fontWeight: "700" }}>{num(s.today)}{s.target ? <Text muted style={{ fontSize: 16 }}> / {num(s.target)}</Text> : null}</Text>
            {s.target ? (
              <>
                <ProgressBar value={s.today ?? 0} max={s.target} />
                <Text muted>{(s.today ?? 0) >= s.target ? tr("steps.reached") : tr("steps.toGo", { n: num(s.target - (s.today ?? 0)) })}</Text>
              </>
            ) : null}
            {s.today == null ? <Text muted>{tr("steps.noToday")}</Text> : null}
          </Card>

          <Card>
            <Text variant="heading">{tr("steps.week")}</Text>
            <StepsChart days={s.days} target={s.target} />
            {s.target ? <Text variant="caption">{tr("steps.dashed", { n: num(s.target) })}</Text> : null}
            <Row style={{ alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>
                <Text variant="caption">{tr("steps.average")}</Text>
                <Text variant="heading">{num(s.average)}</Text>
              </View>
              {s.days_reached != null ? (
                <View style={{ flex: 1 }}>
                  <Text variant="caption">{tr("steps.daysReached")}</Text>
                  <Text variant="heading">{s.days_reached} / {s.days.length}</Text>
                </View>
              ) : null}
            </Row>
          </Card>

          {s.target ? (
            <Card>
              <Text variant="heading">{tr("steps.goal")}</Text>
              <TextField label={tr("steps.goalLabel")} value={draft ?? String(s.target)} onChangeText={setDraft} keyboardType="number-pad" maxLength={5} />
              <ErrorText>{error}</ErrorText>
              <Button title={tr("steps.save")} onPress={save} loading={update.isPending} disabled={draft === null || draft === String(s.target)} />
            </Card>
          ) : null}

          <Text variant="caption">{tr("steps.source")}</Text>
        </>
      ) : null}
    </Screen>
  );
}
