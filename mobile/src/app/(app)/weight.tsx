import { Ionicons } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View } from "react-native";

import { useDeleteWaist, useDeleteWeighIn, useEnergyBalance, useProfile, useWaist, useWeighIns } from "@/api/hooks";
import type { WaistMeasurement, WeighIn } from "@/api/types";
import { formatDay, toISODate } from "@/lib/dates";
import { formatWaist, formatWeight } from "@/lib/units";
import { inRange, MAINTAIN_BAND_KG, weightTrend, type WeightRange } from "@/lib/weightTrend";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, Card, QueryState, Row, Screen, Text, useTheme } from "@/ui";
import { BalanceChart } from "@/ui/BalanceChart";
import { LineChart } from "@/ui/LineChart";
import { RangeChips, Shortcut, WeightChart, WeightHistory, WeightSummary } from "@/ui/WeightParts";

const dayNumber = (iso: string) => Math.round(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);
const HISTORY_DAYS = 730;

export default function Weight() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const weighIns = useWeighIns(HISTORY_DAYS);
  const profile = useProfile();
  const del = useDeleteWeighIn();
  const waist = useWaist();
  const delWaist = useDeleteWaist();
  const energy = useEnergyBalance();
  const units = useAuth(selectUnits);
  const t = useTheme();
  const [range, setRange] = useState<WeightRange>("3m");
  const today = toISODate();

  const list = weighIns.data?.data ?? []; // newest first
  const trend = weightTrend(list, profile.data, today);
  const shown = inRange(list, range, today);
  const target = trend && trend.direction !== 0 ? profile.data?.target_weight_kg ?? null : null;
  const band = trend && trend.direction === 0 ? { lo: trend.start - MAINTAIN_BAND_KG, hi: trend.start + MAINTAIN_BAND_KG } : null;

  const waistList = waist.data?.data ?? []; // newest first
  const waistPoints = [...waistList].reverse().map((w) => ({ x: dayNumber(w.measured_on), y: units === "imperial" ? w.waist_cm / 2.54 : w.waist_cm }));
  const energyDays = energy.data?.data ?? [];
  const verdicts = energyDays.filter((d) => d.balance != null).reverse().slice(0, 7); // newest first
  const verdictLabel = { loss: tr("energy.lossDay"), gain: tr("energy.gainDay"), even: tr("energy.evenDay") } as const;

  const confirmDeleteWaist = (w: WaistMeasurement) =>
    Alert.alert(tr("waist.deleteTitle"), `${formatWaist(w.waist_cm, units)} · ${formatDay(w.measured_on)}`, [
      { text: tr("screens.cancel"), style: "cancel" }, { text: tr("screens.delete"), style: "destructive", onPress: () => delWaist.mutate(w.id) },
    ]);

  const confirmDelete = (w: WeighIn) =>
    Alert.alert(tr("screens.weight.deleteTitle"), `${formatWeight(w.weight_kg, units)} · ${formatDay(w.measured_on)}`, [
      { text: tr("screens.cancel"), style: "cancel" }, { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(w.id) },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.weight.logWeight")} onPress={() => router.push("/add-weight")}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: t.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
            <Ionicons name="add" size={16} color={t.onPrimary} />
            <Text style={{ color: t.onPrimary, fontWeight: "700", fontSize: 14 }}>{tr("screens.weight.log")}</Text>
          </Pressable>
        ),
      }} />
      <QueryState loading={weighIns.isPending} error={weighIns.error} onRetry={weighIns.refetch} />
      {weighIns.data && list.length === 0 ? (
        <Card>
          <Text muted>{tr("screens.weight.none")}</Text>
          <Button title={tr("screens.weight.logWeight")} onPress={() => router.push("/add-weight")} />
        </Card>
      ) : null}
      {trend ? <WeightSummary trend={trend} target={target} units={units} today={today} /> : null}
      {list.length > 0 ? (
        <Card style={{ paddingHorizontal: spacingChart, paddingTop: 12 }}>
          <RangeChips value={range} onChange={setRange} />
          {shown.length > 0 ? <WeightChart list={shown} units={units} target={target} band={band} /> : <Text muted>{tr("screens.weight.noneInRange")}</Text>}
        </Card>
      ) : null}
      {list.length > 0 ? <WeightHistory list={list} units={units} direction={trend?.direction ?? 0} today={today} onDelete={confirmDelete} /> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Shortcut icon="resize-outline" label={tr("screens.weight.waist")} onPress={() => router.push("/add-waist")} />
        <Shortcut icon="camera-outline" label={tr("screens.weight.photos")} onPress={() => router.push("/progress-photos")} />
      </View>
      <Card>
        <Text variant="heading">{tr("energy.title")}</Text>
        {verdicts.length === 0 ? <Text muted>{tr("energy.none")}</Text> : null}
        <BalanceChart days={energyDays} />
        {verdicts.map((d) => (
          <Row key={d.date}>
            <Text>{formatDay(d.date)}</Text>
            <Text style={{ color: d.kind === "loss" ? t.primary : d.kind === "gain" ? t.danger : t.muted }}>
              {verdictLabel[d.kind!]} · {d.balance! > 0 ? "+" : ""}{d.balance} kcal
            </Text>
          </Row>
        ))}
        <Text variant="caption">{tr("energy.note")}</Text>
      </Card>
      {waistList.length > 0 ? (
        <>
          <Card>
            <Text variant="heading">{tr("waist.title")}</Text>
            <LineChart points={waistPoints} label={tr("waist.chartLabel")} />
          </Card>
          {waistList.map((w) => (
            <Row key={w.id}>
              <Text onLongPress={() => confirmDeleteWaist(w)}>{formatDay(w.measured_on)}</Text>
              <Text muted>{formatWaist(w.waist_cm, units)}</Text>
            </Row>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const spacingChart = 12;
