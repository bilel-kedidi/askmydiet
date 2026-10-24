import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { api } from "@/api/client";
import { errorMessage } from "@/lib/forms";
import { Button, ErrorText, Screen, Text, TextField } from "@/ui";

// Opened by the deep link coachdiet://reset-password?token=...
export default function ResetPassword() {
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

  if (!token) return <Screen><Text>This reset link is missing its token. Request a new one.</Text></Screen>;

  return (
    <Screen>
      {done ? (
        <>
          <Text>Password updated. You can log in now.</Text>
          <Button title="Go to login" onPress={() => router.replace("/login")} />
        </>
      ) : (
        <>
          <TextField label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" hint="At least 8 characters" />
          <ErrorText>{error}</ErrorText>
          <Button title="Update password" onPress={submit} loading={busy} disabled={password.length < 8} />
        </>
      )}
    </Screen>
  );
}
