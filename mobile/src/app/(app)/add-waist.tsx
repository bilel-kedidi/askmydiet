import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useSaveWaist, useWaist } from "@/api/hooks";
import { formatDay } from "@/lib/dates";
import { errorMessage, fieldErrors, parseNumber } from "@/lib/forms";
import { formatWaist, round1, waistFromInput, waistLabel } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen } from "@/ui";
import { MeasureEntry } from "@/ui/MeasureEntry";

export default function AddWaist() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const save = useSaveWaist();
  const units = useAuth(selectUnits);
  const last = useWaist().data?.data[0]; // newest first
  const [waist, setWaist] = useState("");
  const cm = waistFromInput(waist, units);
  const fe = fieldErrors(save.error);
  const unit = waistLabel(units);

  const shown = (v: number) => (units === "imperial" ? round1(v / 2.54) : v);
  useEffect(() => {
    if (last && !waist) setWaist(String(shown(last.waist_cm)));
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastNum = last ? shown(last.waist_cm) : undefined;
  const cur = parseNumber(waist);
  const valid = cur !== undefined && !Number.isNaN(cur) && lastNum !== undefined;
  const delta = valid ? round1(cur - lastNum) : null;

  return (
    <Screen footer={<Button title={tr("waist.save")} onPress={() => save.mutate(cm!, { onSuccess: () => router.back() })} loading={save.isPending} disabled={!cm || Number.isNaN(cm)} />}>
      <MeasureEntry
        value={waist}
        onChange={setWaist}
        unit={unit}
        step={0.5}
        start={lastNum ?? (units === "imperial" ? 32 : 80)}
        lastLine={last ? tr("forms.measure.last", { value: formatWaist(last.waist_cm, units), when: formatDay(last.measured_on) }) : null}
        deltaText={delta ? `${delta > 0 ? "+" : "−"}${Math.abs(delta)} ${unit}` : null}
        good={delta ? delta < 0 : null}
        note={tr("waist.hint")}
      />
      {fe.waist_cm ? <ErrorText>{fe.waist_cm}</ErrorText> : null}
      {save.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(save.error)}</ErrorText> : null}
    </Screen>
  );
}
