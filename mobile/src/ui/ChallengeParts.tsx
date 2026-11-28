import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { useChallenges } from "@/api/hooks";
import type { ChallengeDay, ChallengeKey } from "@/api/types";
import { Card, LinkText, ProgressBar, Row, Text, spacing } from "./index";
import { useTheme } from "./theme";

export const CHALLENGE_ICONS: Record<ChallengeKey, React.ComponentProps<typeof Ionicons>["name"]> = {
  log_meals: "restaurant", water: "water", steps: "walk", habit: "calendar",
};

export function ChallengeBadge({ id, size = 44 }: { id: ChallengeKey; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.tint, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={CHALLENGE_ICONS[id]} size={size * 0.5} color={t.primary} />
    </View>
  );
}

/** One circle per day, seven to a row: ticked when done, hollow when missed, faint when still to come. */
export function DayGrid({ days, today }: { days: ChallengeDay[]; today: string }) {
  const { t: tr } = useTranslation();
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {days.map((day, i) => (
        <View key={day.date} style={{ width: `${100 / 7}%`, alignItems: "center", paddingVertical: 4 }}>
          <View accessible accessibilityLabel={tr(day.done ? "challenges.dayDone" : day.done === null ? "challenges.dayAhead" : "challenges.dayOpen", { n: i + 1 })}
            style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: day.done ? t.primary : "transparent",
              borderWidth: day.date === today ? 2 : 1, borderColor: day.date === today ? t.text : day.done ? t.primary : t.border, opacity: day.done === null ? 0.5 : 1 }}>
            {day.done ? <Ionicons name="checkmark" size={18} color={t.onPrimary} /> : <Text variant="caption">{i + 1}</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The entry on Today: progress of the running challenge, or an invitation. Nothing at all in wellbeing mode. */
export function ChallengeCard() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const board = useChallenges().data;
  if (!board?.available) return null;
  const a = board.active;

  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/challenges")}>
      <Card>
        {a ? (
          <View style={{ gap: spacing.sm }}>
            <Row style={{ justifyContent: "flex-start", gap: spacing.md }}>
              <ChallengeBadge id={a.key} />
              <View style={{ flex: 1 }}>
                <Text variant="heading">{tr(`challenges.name.${a.key}`)}</Text>
                <Text muted>{tr("challenges.progress", { done: a.done_days, goal: a.goal })}</Text>
              </View>
            </Row>
            <ProgressBar value={a.done_days} max={a.goal} />
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            <Text variant="heading">{tr("challenges.title")}</Text>
            <Text muted>{tr("challenges.invite")}</Text>
            <LinkText>{tr("challenges.choose")}</LinkText>
          </View>
        )}
      </Card>
    </Pressable>
  );
}
