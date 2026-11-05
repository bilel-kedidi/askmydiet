import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreateWeighIn, useDashboard, useProfile, useWeighIns } from "@/api/hooks";
import { formatDay } from "@/lib/dates";
import { errorMessage, fieldErrors, parseNumber } from "@/lib/forms";
import { formatWeight, round1, weightFromInput, weightInput, weightLabel } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen } from "@/ui";
import { MeasureEntry } from "@/ui/MeasureEntry";

export default function AddWeight() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const create = useCreateWeighIn();
  const units = useAuth(selectUnits);
  const last = useWeighIns().data?.data[0]; // newest first
  const target = useProfile().data?.target_weight_kg ?? null;
  const progress = useDashboard().data?.weight.progress_pct ?? null;
  const [weight, setWeight] = useState("");
  const kg = weightFromInput(weight, units);
  const fe = fieldErrors(create.error);

  // Start from the last weigh-in so a small change is a nudge, not a retype.
  useEffect(() => {
    if (last && !weight) setWeight(weightInput(last.weight_kg, units));
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const unit = weightLabel(units);
  const lastNum = last ? parseNumber(weightInput(last.weight_kg, units)) : undefined;
  const cur = parseNumber(weight);
  const valid = cur !== undefined && !Number.isNaN(cur) && lastNum !== undefined;
  const delta = valid ? round1(cur - lastNum) : null;
  const targetNum = target != null ? parseNumber(weightInput(target, units)) : undefined;
  const good = valid && delta && targetNum !== undefined ? Math.abs(cur - targetNum) < Math.abs(lastNum - targetNum) : null;

  return (
    <Screen
      footer={
        <Button
          title={tr("forms.addWeight.save")}
          onPress={() => create.mutate({ weight_kg: kg }, { onSuccess: () => router.back() })}
          loading={create.isPending}
          disabled={!kg || Number.isNaN(kg)}
        />
      }
    >
      <MeasureEntry
        value={weight}
        onChange={setWeight}
        unit={unit}
        step={0.1}
        start={lastNum ?? 70}
        lastLine={last ? tr("forms.measure.last", { value: formatWeight(last.weight_kg, units), when: formatDay(last.measured_on) }) : null}
        deltaText={delta ? `${delta > 0 ? "+" : "−"}${Math.abs(delta)} ${unit}` : null}
        good={good}
        progressPct={progress}
        goalLine={target != null && valid && targetNum !== undefined ? tr("forms.measure.toGo", { goal: formatWeight(target, units), left: `${round1(Math.abs(cur - targetNum))} ${unit}` }) : null}
      />
      {fe.weight_kg ? <ErrorText>{fe.weight_kg}</ErrorText> : null}
      {fe.measured_on ? <ErrorText>{tr("forms.addWeight.already")}</ErrorText> : null}
      {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
    </Screen>
  );
}
