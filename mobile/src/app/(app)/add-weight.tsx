import { useRouter } from "expo-router";
import { useState } from "react";

import { useCreateWeighIn } from "@/api/hooks";
import { errorMessage, fieldErrors } from "@/lib/forms";
import { weightFromInput, weightLabel } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen, TextField } from "@/ui";

export default function AddWeight() {
  const router = useRouter();
  const create = useCreateWeighIn();
  const units = useAuth(selectUnits);
  const [weight, setWeight] = useState("");
  const kg = weightFromInput(weight, units);
  const fe = fieldErrors(create.error);

  return (
    <Screen>
      <TextField label={`Weight (${weightLabel(units)})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" error={fe.weight_kg} autoFocus />
      {fe.measured_on ? <ErrorText>You already logged a weigh-in today. Long-press it on the Weight tab to delete it first.</ErrorText> : null}
      {create.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(create.error)}</ErrorText> : null}
      <Button
        title="Save weigh-in"
        onPress={() => create.mutate({ weight_kg: kg }, { onSuccess: () => router.back() })}
        loading={create.isPending}
        disabled={!kg || Number.isNaN(kg)}
      />
    </Screen>
  );
}
