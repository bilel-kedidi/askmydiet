import { useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "@/api/client";
import { errorMessage } from "@/lib/forms";
import { Button, ErrorText, Screen, Text, TextField } from "@/ui";

export default function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post("/auth/password_reset", { email: email.trim() }, false);
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      {sent ? (
        <Text>{t("auth.resetSent")}</Text>
      ) : (
        <>
          <Text muted>{t("auth.resetIntro")}</Text>
          <TextField label={t("auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
          <ErrorText>{error}</ErrorText>
          <Button title={t("auth.sendReset")} onPress={submit} loading={busy} disabled={!email} />
        </>
      )}
    </Screen>
  );
}
