import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useAddWater, useCurrentFast, useDashboard, useEndFast, useFasts, useStartFast } from "@/api/hooks";
import { cancelGoalReminder, clock, progressOf, protocolLabel, scheduleGoalReminder, STAGES, stageIndex, TIERS, tierColor, whenLabel } from "@/lib/fasting";
import { errorMessage } from "@/lib/forms";
import { formatVolume, waterPresets } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { ErrorText, QueryState, Text, spacing } from "@/ui";
import { useNow } from "@/ui/useNow";

// This screen is always dark, whatever the system theme: the coloured plan tiles are designed against it.
const D = { bg: "#0E1116", card: "#171B22", border: "#2A303A", text: "#F3F4F6", muted: "#9CA3AF", accent: "#66C79B", ink: "#10241B" };

const Light = ({ children, style }: { children: React.ReactNode; style?: object }) => <Text style={[{ color: D.text }, style]}>{children}</Text>;
const Dim = ({ children, style }: { children: React.ReactNode; style?: object }) => <Text variant="caption" style={[{ color: D.muted }, style]}>{children}</Text>;

function Bar({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={{ flexDirection: "row", gap: spacing.md, padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), backgroundColor: D.card, borderTopWidth: 0.5, borderTopColor: D.border }}>{children}</View>;
}

function Btn({ title, onPress, loading, disabled, quiet, icon }: { icon?: React.ComponentProps<typeof Ionicons>["name"]; title: string; onPress: () => void; loading?: boolean; disabled?: boolean; quiet?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading} onPress={onPress}
      style={{ flex: 1, borderRadius: 999, paddingVertical: 15, alignItems: "center", backgroundColor: quiet ? D.card : D.accent, borderWidth: quiet ? 0.5 : 0, borderColor: D.border, opacity: disabled || loading ? 0.5 : 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {icon ? <Ionicons name={icon} size={18} color={quiet ? D.text : D.ink} /> : null}
        <Text style={{ color: quiet ? D.text : D.ink, fontWeight: "700", fontSize: 15 }}>{loading ? "…" : title}</Text>
      </View>
    </Pressable>
  );
}

export default function Fasting() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const units = useAuth(selectUnits);
  const current = useCurrentFast();
  const history = useFasts();
  const start = useStartFast();
  const end = useEndFast();
  const addWater = useAddWater();
  const dash = useDashboard().data;
  const [picked, setPicked] = useState("16_8");
  const [custom, setCustom] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fast = current.data?.fast ?? null;
  const now = useNow(!!fast);
  const protocols = current.data?.protocols ?? [];
  const find = (key: string) => protocols.find((x) => x.key === key);

  const customHours = Number(custom);
  const customOk = Number.isInteger(customHours) && customHours >= 1 && customHours <= 72;
  const canStart = picked !== "custom" || customOk;

  const begin = () => {
    setError(null);
    if (!find(picked)?.available) return router.push("/promo");
    start.mutate({ protocol: picked, target_hours: picked === "custom" ? customHours : undefined }, {
      onSuccess: (f) => void scheduleGoalReminder(f),
      onError: (e) => (e instanceof ApiError && e.status === 403 ? router.push("/promo") : setError(errorMessage(e))),
    });
  };

  const stop = () => {
    if (!fast) return;
    const p = progressOf(fast);
    const finish = () => end.mutate(undefined, { onSuccess: () => void cancelGoalReminder() });
    if (p.reached) return finish();
    Alert.alert(tr("fasting.endTitle"), tr("fasting.endBody", { hours: Math.floor(p.elapsed / 3600), goal: fast.target_hours }), [
      { text: tr("fasting.keepGoing"), style: "cancel" },
      { text: tr("fasting.endConfirm"), style: "destructive", onPress: finish },
    ]);
  };

  const finished = (history.data?.data ?? []).filter((f) => f.ended_at).slice(0, 10);
  const water = waterPresets(units)[0];

  if (fast) {
    const p = progressOf(fast, now);
    const color = tierColor(fast.protocol);
    const current_stage = stageIndex(p.elapsed);
    return (
      <View style={{ flex: 1, backgroundColor: D.bg }}>
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Light style={{ fontSize: 24, fontWeight: "700" }}>{protocolLabel(fast.protocol, fast.target_hours)}</Light>
            <Dim>{Math.round(p.fraction * 100)}%</Dim>
          </View>

          <View style={{ backgroundColor: color, borderRadius: 24, padding: spacing.xl, gap: spacing.xs }}>
            <Text variant="caption" style={{ color: D.ink }}>{p.reached ? tr("fasting.goalReached") : tr("fasting.timeLeft")}</Text>
            <Text style={{ color: D.ink, fontSize: 46, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{p.reached ? clock(p.elapsed) : clock(p.remaining)}</Text>
            <View style={{ height: 8, borderRadius: 99, backgroundColor: "rgba(16,36,27,0.2)", marginTop: spacing.sm }}>
              <View style={{ width: `${Math.round(p.fraction * 100)}%`, height: 8, borderRadius: 99, backgroundColor: D.ink }} />
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text variant="caption" style={{ color: D.ink }}>{whenLabel(fast.started_at)}</Text>
              <Text variant="caption" style={{ color: D.ink }}>{whenLabel(fast.goal_at)}</Text>
            </View>
          </View>

          <Light style={{ fontSize: 16, fontWeight: "700", marginTop: spacing.sm }}>{tr("fasting.body")}</Light>
          <View style={{ backgroundColor: D.card, borderRadius: 20, borderWidth: 0.5, borderColor: D.border, paddingHorizontal: spacing.lg }}>
            {STAGES.map((s, i) => {
              const done = i < current_stage;
              const now_ = i === current_stage;
              return (
                <View key={s.key} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, borderTopWidth: i ? 0.5 : 0, borderTopColor: D.border }}>
                  <Ionicons name={done ? "checkmark-circle" : now_ ? "flame" : "ellipse-outline"} size={20} color={done || now_ ? D.accent : D.muted} />
                  <Text style={{ flex: 1, color: now_ ? D.accent : done ? D.text : D.muted, fontWeight: now_ ? "700" : "400" }}>{tr(`fasting.stage.${s.key}`)}</Text>
                  <Dim>{s.to === null ? `${s.from} h+` : `${s.from}–${s.to} h`}</Dim>
                </View>
              );
            })}
          </View>
          <Dim>{tr("fasting.stagesNote")}</Dim>
          {dash ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: D.card, borderRadius: 16, borderWidth: 0.5, borderColor: D.border, padding: spacing.md }}>
              <Ionicons name="water" size={18} color="#8FB4F5" />
              <Light>{tr("fasting.waterToday", { amount: `${formatVolume(dash.water.consumed_ml, units)}${dash.water.target_ml ? ` / ${formatVolume(dash.water.target_ml, units)}` : ""}` })}</Light>
            </View>
          ) : null}
        </ScrollView>
        <Bar>
          <Btn title={tr("fasting.end")} quiet={!p.reached} onPress={stop} loading={end.isPending} />
          <Btn icon="water" title={tr("fasting.waterBtn", { label: water.label })} onPress={() => addWater.mutate({ amount_ml: water.ml })} disabled={addWater.isPending} />
        </Bar>
      </View>
    );
  }

  const selected = find(picked);
  const planName = protocolLabel(picked, customHours || 0);
  return (
    <View style={{ flex: 1, backgroundColor: D.bg }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <QueryState loading={current.isPending} error={current.error} onRetry={current.refetch} />
        {TIERS.map((tier) => (
          <View key={tier.key} style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            <Light style={{ fontWeight: "700" }}>{tr(`fasting.tier.${tier.key}`)}{tier.key !== "custom" ? <Text style={{ color: D.muted, fontWeight: "400" }}>{`  ·  ${tr(`fasting.tier.${tier.key}Hint`)}`}</Text> : null}</Light>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {tier.plans.map((key) => {
                const x = find(key);
                const on = picked === key;
                return (
                  <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${protocolLabel(key, x?.hours ?? 0)}${x && !x.available ? `, ${tr("fasting.premium")}` : ""}`} onPress={() => setPicked(key)}
                    style={{ flex: 1, backgroundColor: tier.color, borderRadius: 18, padding: spacing.md, borderWidth: 3, borderColor: on ? "#FFFFFF" : "transparent", minHeight: 78, justifyContent: "space-between" }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ color: D.ink, fontSize: 22, fontWeight: "700" }}>{key === "custom" ? tr("fasting.tier.custom") : protocolLabel(key, x?.hours ?? 0)}</Text>
                      {x && !x.available ? <View accessibilityLabel={tr("fasting.premium")} style={{ backgroundColor: D.ink, borderRadius: 99, width: 26, height: 26, alignItems: "center", justifyContent: "center" }}><Ionicons name="lock-closed" size={14} color={tier.color} /></View> : on ? <Ionicons name="checkmark-circle" size={20} color={D.ink} /> : null}
                    </View>
                    <Text variant="caption" style={{ color: D.ink }}>{tr(`fasting.desc.${key}`)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}

        {picked === "custom" ? (
          <View style={{ backgroundColor: D.card, borderRadius: 18, borderWidth: 0.5, borderColor: D.border, padding: spacing.md, gap: spacing.xs }}>
            <Dim>{tr("fasting.customHint")}</Dim>
            <TextInput value={custom} onChangeText={setCustom} keyboardType="number-pad" accessibilityLabel={tr("fasting.customHint")} placeholder="30" placeholderTextColor={D.muted}
              style={{ color: D.text, fontSize: 20, paddingVertical: 6 }} />
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        <Light style={{ fontWeight: "700", marginTop: spacing.lg }}>{tr("fasting.history")}</Light>
        {finished.length === 0 ? <Dim>{tr("fasting.noHistory")}</Dim> : null}
        {finished.map((f) => (
          <View key={f.id} style={{ backgroundColor: D.card, borderRadius: 16, borderWidth: 0.5, borderColor: D.border, padding: spacing.md, gap: 2 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Light>{protocolLabel(f.protocol, f.target_hours)} · {whenLabel(f.started_at)}</Light>
              <Text variant="caption" style={{ color: f.completed ? D.accent : D.muted }}>{f.completed ? tr("fasting.completed") : tr("fasting.endedEarly")}</Text>
            </View>
            <Dim>{clock(f.elapsed_seconds)} / {tr("fasting.hours", { n: f.target_hours })}</Dim>
          </View>
        ))}
      </ScrollView>
      <Bar>
        <Btn title={selected && !selected.available ? tr("fasting.unlock") : tr("fasting.startPlan", { plan: planName })} onPress={begin} loading={start.isPending} disabled={!canStart} />
      </Bar>
    </View>
  );
}
