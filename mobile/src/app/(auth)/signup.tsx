import { useState } from "react";
import { useTranslation } from "react-i18next";

import { fieldErrors, errorMessage } from "@/lib/forms";
import { useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen, TextField } from "@/ui";
import { LegalLinks } from "@/ui/LegalLinks";

export default function Signup() {
  const { t } = useTranslation();
  const signup = useAuth((s) => s.signup);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const fe = fieldErrors(error);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signup({ email: email.trim(), password, name: name.trim() });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <TextField label={t("auth.nameOptional")} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
      <TextField label={t("auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" error={fe.email} />
      <TextField label={t("auth.password")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" hint={t("auth.min8")} error={fe.password} />
      {error && !Object.keys(fe).length ? <ErrorText>{errorMessage(error)}</ErrorText> : null}
      <Button title={t("auth.createAccount")} onPress={submit} loading={busy} disabled={!email || password.length < 8} />
      <LegalLinks />
    </Screen>
  );
}
