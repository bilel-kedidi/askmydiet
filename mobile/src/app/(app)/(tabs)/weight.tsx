import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { useDeleteWaist, useDeleteWeighIn, useEnergyBalance, useProfile, useWaist, useWeighIns } from "@/api/hooks";
import type { WaistMeasurement, WeighIn } from "@/api/types";
import { formatDay } from "@/lib/dates";
import { formatWaist, formatWeight, kgToLb } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, Card, QueryState, Row, Screen, Text, useTheme } from "@/ui";
import { BalanceChart } from "@/ui/BalanceChart";
import { LineChart } from "@/ui/LineChart";

const dayNumber = (iso: string) => Math.round(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);

export default function Weight() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const weighIns = useWeighIns();
  const profile = useProfile();
  const del = useDeleteWeighIn();
  const waist = useWaist();
  const delWaist = useDeleteWaist();
  const energy = useEnergyBalance();
  const units = useAuth(selectUnits);
  const t = useTheme();
  const show = (kg: number) => (units === "imperial" ? kgToLb(kg) : kg);

  const list = weighIns.data?.data ?? []; // newest first
  const points = [...list].reverse().map((w) => ({ x: dayNumber(w.measured_on), y: show(w.weight_kg) }));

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
      <Button title={tr("screens.weight.logWeight")} onPress={() => router.push("/add-weight")} />
      <Button title={tr("waist.log")} variant="secondary" onPress={() => router.push("/add-waist")} />
      <Button title={tr("screens.progressPhotos.title")} variant="secondary" onPress={() => router.push("/progress-photos")} />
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
      <QueryState loading={weighIns.isPending} error={weighIns.error} onRetry={weighIns.refetch} />
      {points.length > 0 ? (
        <Card>
          <LineChart points={points} target={profile.data?.target_weight_kg != null ? show(profile.data.target_weight_kg) : null} />
          {profile.data?.target_weight_kg ? <Text variant="caption">{tr("screens.weight.target", { weight: formatWeight(profile.data.target_weight_kg, units) })}</Text> : null}
        </Card>
      ) : null}
      {weighIns.data && list.length === 0 ? <Text muted>{tr("screens.weight.none")}</Text> : null}
      {list.map((w) => (
        <Row key={w.id}>
          <Text onLongPress={() => confirmDelete(w)}>{formatDay(w.measured_on)}</Text>
          <Text muted>{formatWeight(w.weight_kg, units)}</Text>
        </Row>
      ))}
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
