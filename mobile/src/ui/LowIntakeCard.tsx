import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, Card, Text } from "./index";
import { useTheme } from "./theme";

/** Shown when yesterday's log had food but far too little. It asks, then encourages; it never shows the number. */
export function LowIntakeCard({ oneMeal = false }: { oneMeal?: boolean }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const router = useRouter();
  return (
    <Card style={{ borderWidth: 1, borderColor: t.warn }}>
      <Text variant="heading">{tr("care.lowTitle")}</Text>
      <Text>{tr(oneMeal ? "care.lowBodyOneMeal" : "care.lowBody")}</Text>
      <Text muted>{tr("care.lowHelp")}</Text>
      <Button title={tr("care.talk")} variant="secondary" onPress={() => router.push("/coach")} />
    </Card>
  );
}
