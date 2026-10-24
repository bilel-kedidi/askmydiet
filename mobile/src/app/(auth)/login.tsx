import { Link } from "expo-router";
import { useState } from "react";

import { errorMessage } from "@/lib/forms";
import { useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen, Text, TextField } from "@/ui";

export default function Login() {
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
      <Text variant="title" style={{ marginTop: 48 }}>Welcome back</Text>
      <Text muted>Log in to continue your plan.</Text>
      <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
      <ErrorText>{error}</ErrorText>
      <Button title="Log in" onPress={submit} loading={busy} disabled={!email || !password} />
      <Link href="/forgot-password"><Text variant="caption">Forgot password?</Text></Link>
      <Link href="/signup"><Text variant="caption">New here? Create an account</Text></Link>
    </Screen>
  );
}
