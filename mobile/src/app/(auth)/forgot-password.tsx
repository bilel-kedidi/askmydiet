import { useState } from "react";

import { api } from "@/api/client";
import { errorMessage } from "@/lib/forms";
import { Button, ErrorText, Screen, Text, TextField } from "@/ui";

export default function ForgotPassword() {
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
        <Text>If that email has an account, a reset link is on its way. Open it on this phone.</Text>
      ) : (
        <>
          <Text muted>We'll email you a link to choose a new password.</Text>
          <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
          <ErrorText>{error}</ErrorText>
          <Button title="Send reset link" onPress={submit} loading={busy} disabled={!email} />
        </>
      )}
    </Screen>
  );
}
