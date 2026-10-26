import { Link } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { errorMessage } from "@/lib/forms";
import { useAuth } from "@/stores/auth";
import { Button, ErrorText, LinkText, Screen, Text, TextField } from "@/ui";

export default function Login() {
  const { t } = useTranslation();
  const login = useAuth((s) => s.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Text variant="title" style={{ marginTop: 48 }}>{t("auth.welcomeBack")}</Text>
      <Text muted>{t("auth.loginIntro")}</Text>
      <TextField label={t("auth.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <TextField label={t("auth.password")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
      <ErrorText>{error}</ErrorText>
      <Button title={t("auth.logIn")} onPress={submit} loading={busy} disabled={!email || !password} />
      <Link href="/forgot-password"><LinkText>{t("auth.forgot")}</LinkText></Link>
      <Link href="/signup"><LinkText>{t("auth.newHere")}</LinkText></Link>
    </Screen>
  );
}
