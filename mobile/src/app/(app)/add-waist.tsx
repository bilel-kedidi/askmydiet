import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useSaveWaist } from "@/api/hooks";
import { errorMessage, fieldErrors } from "@/lib/forms";
import { waistFromInput, waistLabel } from "@/lib/units";
import { selectUnits, useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen, Text, TextField } from "@/ui";

export default function AddWaist() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const save = useSaveWaist();
  const units = useAuth(selectUnits);
  const [waist, setWaist] = useState("");
  const cm = waistFromInput(waist, units);
  const fe = fieldErrors(save.error);

  return (
    <Screen>
      <TextField label={tr("waist.label", { unit: waistLabel(units) })} value={waist} onChangeText={setWaist} keyboardType="decimal-pad" error={fe.waist_cm} autoFocus />
      <Text variant="caption">{tr("waist.hint")}</Text>
      {save.error && !Object.keys(fe).length ? <ErrorText>{errorMessage(save.error)}</ErrorText> : null}
      <Button title={tr("waist.save")} onPress={() => save.mutate(cm!, { onSuccess: () => router.back() })} loading={save.isPending} disabled={!cm || Number.isNaN(cm)} />
    </Screen>
  );
}
