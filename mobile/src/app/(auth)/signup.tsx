import { useState } from "react";

import { fieldErrors, errorMessage } from "@/lib/forms";
import { useAuth } from "@/stores/auth";
import { Button, ErrorText, Screen, TextField } from "@/ui";

export default function Signup() {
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
      <TextField label="Name (optional)" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
      <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" error={fe.email} />
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" hint="At least 8 characters" error={fe.password} />
      {error && !Object.keys(fe).length ? <ErrorText>{errorMessage(error)}</ErrorText> : null}
      <Button title="Create account" onPress={submit} loading={busy} disabled={!email || password.length < 8} />
    </Screen>
  );
}
