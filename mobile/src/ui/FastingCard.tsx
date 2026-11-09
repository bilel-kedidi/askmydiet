import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { useCurrentFast } from "@/api/hooks";
import { clock, progressOf, protocolLabel, whenLabel } from "@/lib/fasting";
import { Button, ProgressBar, Row, Text, spacing, useTheme } from "@/ui";
import { useNow } from "@/ui/useNow";

/** The fasting section at the bottom of the Calories card: live countdown and progress, or a one-tap start when not fasting. */
export function FastingStrip() {
  const { t: tr } = useTranslation();
  const t = useTheme();
  const router = useRouter();
  const fast = useCurrentFast().data?.fast ?? null;
  const now = useNow(!!fast);
  const divider = <View style={{ height: 0.5, backgroundColor: t.border, marginVertical: spacing.xs }} />;

  if (!fast) {
    return (
      <>
        {divider}
        <Row>
          <Text muted style={{ flex: 1 }}>{tr("fasting.idle")}</Text>
          <View style={{ width: 180 }}><Button title={tr("fasting.start")} onPress={() => router.push("/fasting")} /></View>
        </Row>
      </>
    );
  }

  const p = progressOf(fast, now);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/fasting")} style={{ gap: spacing.sm }}>
      {divider}
      <Row>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: t.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Ionicons name="timer-outline" size={14} color={t.primary} />
          <Text variant="caption" style={{ color: t.primary, fontWeight: "700" }}>{tr("fasting.cardTitle")} {protocolLabel(fast.protocol, fast.target_hours)}</Text>
        </View>
        <Text variant="heading">{p.reached ? tr("fasting.goalReached") : tr("fasting.left", { time: clock(p.remaining) })}</Text>
      </Row>
      <ProgressBar value={Math.round(p.fraction * 100)} max={100} />
      <Row>
        <Text variant="caption">{whenLabel(fast.started_at)}</Text>
        <Text variant="caption">{tr("fasting.endsAt", { when: whenLabel(fast.goal_at) })}</Text>
      </Row>
    </Pressable>
  );
}
