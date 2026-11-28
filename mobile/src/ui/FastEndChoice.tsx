import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, View } from "react-native";

import type { Fast } from "@/api/types";
import { type EndChoice, startMs, whenLabel } from "@/lib/fasting";
import { Button, Card, ErrorText, Text, spacing } from "./index";

/**
 * "When did you stop fasting?" for a fast that is well past its goal or had a meal logged during it, so a forgotten
 * fast is saved with the real end time instead of hours too long.
 */
export function FastEndChoice({ fast, choices, onEnd, onCancel, busy }: {
  fast: Fast; choices: EndChoice[]; onEnd: (at: Date) => void; onCancel: () => void; busy?: boolean;
}) {
  const { t: tr } = useTranslation();
  const [picking, setPicking] = useState<"date" | "time" | null>(null);
  const [draft, setDraft] = useState<Date>(choices[0].at);
  const [error, setError] = useState<string | null>(null);
  const label = (c: EndChoice) =>
    c.key === "now" ? tr("fasting.endNow") : tr(c.key === "goal" ? "fasting.endAtGoal" : "fasting.endAtMeal", { when: whenLabel(c.at.toISOString()) });

  const finishPick = (d: Date) => {
    if (d.getTime() <= startMs(fast) || d.getTime() > Date.now()) return setError(tr("fasting.pickRange"));
    setError(null);
    onEnd(d);
  };

  return (
    <Card>
      <Text variant="heading">{tr("fasting.endWhenTitle")}</Text>
      <Text muted>{tr("fasting.endWhenBody")}</Text>
      <View style={{ gap: spacing.sm }}>
        {choices.map((c, i) => (
          <Button key={c.key} title={label(c)} variant={i === 0 ? "primary" : "secondary"} onPress={() => onEnd(c.at)} disabled={busy} />
        ))}
        <Button title={tr("fasting.endPick")} variant="secondary" onPress={() => setPicking("date")} disabled={busy} />
        <Button title={tr("fasting.keepGoing")} variant="secondary" onPress={onCancel} disabled={busy} />
      </View>
      <ErrorText>{error}</ErrorText>
      {picking ? (
        <DateTimePicker
          value={draft}
          mode={Platform.OS === "ios" ? "datetime" : picking}
          minimumDate={new Date(startMs(fast))}
          maximumDate={new Date()}
          onChange={(event, d) => {
            if (event.type === "dismissed" || !d) return setPicking(null);
            if (Platform.OS === "android" && picking === "date") {
              // Android shows the date and the time in two dialogs: keep the date, then ask for the time.
              setDraft(new Date(d.getFullYear(), d.getMonth(), d.getDate(), draft.getHours(), draft.getMinutes()));
              return setPicking("time");
            }
            setPicking(null);
            setDraft(d);
            finishPick(d);
          }}
        />
      ) : null}
    </Card>
  );
}
