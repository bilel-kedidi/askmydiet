import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "@/api/client";
import { errorMessage } from "@/lib/forms";
import { Button, ErrorText, Screen, Text, TextField } from "@/ui";

// Opened by the deep link askmydiet://reset-password?token=...
export default function ResetPassword() {
  const { t } = useTranslation();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.patch("/auth/password_reset", { token, password }, false);
      setDone(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!token) return <Screen><Text>{t("auth.resetMissingToken")}</Text></Screen>;

  return (
    <Screen>
      {done ? (
        <>
          <Text>{t("auth.passwordUpdated")}</Text>
          <Button title={t("auth.goToLogin")} onPress={() => router.replace("/login")} />
        </>
      ) : (
        <>
          <TextField label={t("auth.newPassword")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" hint={t("auth.min8")} />
          <ErrorText>{error}</ErrorText>
          <Button title={t("auth.updatePassword")} onPress={submit} loading={busy} disabled={password.length < 8} />
        </>
      )}
    </Screen>
  );
}
