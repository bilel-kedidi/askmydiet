import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "@/api/client";
import { errorMessage } from "@/lib/forms";
import { selectIsSignedIn, useAuth } from "@/stores/auth";
import { View } from "react-native";

import { Button, Centered, Text } from "@/ui";

// Opened by the deep link askmydiet://confirm-email?token=... (works signed in or out).
export default function ConfirmEmail() {
  const { t } = useTranslation();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const router = useRouter();
  const signedIn = useAuth(selectIsSignedIn);
  const refreshUser = useAuth((s) => s.refreshUser);
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage(t("auth.confirmMissingToken"));
      return;
    }
    api.patch("/auth/email_confirmation", { token }, false)
      .then(async () => {
        if (signedIn) await refreshUser();
        setState("done");
      })
      .catch((e) => {
        setState("error");
        setMessage(errorMessage(e));
      });
  }, [token, signedIn, refreshUser, t]);

  return (
    <Centered>
      {state === "working" ? <Text muted>{t("auth.confirming")}</Text> : null}
      {state === "done" ? <Text variant="heading">{t("auth.confirmed")}</Text> : null}
      {state === "error" ? <Text style={{ textAlign: "center" }}>{message}</Text> : null}
      {state !== "working" ? (
        <View style={{ alignSelf: "stretch" }}>
          <Button title={t("auth.continue")} onPress={() => router.replace(signedIn ? "/" : "/login")} />
        </View>
      ) : null}
    </Centered>
  );
}
