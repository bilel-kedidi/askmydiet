import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreateWeighIn } from "@/api/hooks";
import { errorMessage, fieldErrors } from "@/lib/forms";
import { weightFromInput, weightLabel } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen, TextField } from "@/ui";

export default function AddWeight() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const create = useCreateWeighIn();
  const units = useAuth(selectUnits);
  const [weight, setWeight] = useState("");
  const kg = weightFromInput(weight, units);
  const fe = fieldErrors(create.error);

  return (
    <Screen>
      <TextField label={tr("forms.addWeight.weight", { unit: weightLabel(units) })} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={fe.weight_kg} autoFocus />
      {fe.measured_on ? <ErrorText>{tr("forms.addWeight.already")}</ErrorText> : null}
      {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
      <Button
        title={tr("forms.addWeight.save")}
        onPress={() => create.mutate({ weight_kg: kg }, { onSuccess: () => router.back() })}
        loading={create.isPending}
        disabled={!kg || Number.isNaN(kg)}
      />
    </Screen>
  );
}
