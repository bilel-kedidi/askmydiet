import * as Updates from "expo-updates";
import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Linking, View } from "react-native";

import { Button, Centered, Text, spacing, useTheme } from "@/ui";
import { useAppUpdate } from "./useAppUpdate";

/**
 * Wraps the app. A build below the server's minimum version sees only a blocking "update" screen; a build below the
 * latest version gets a dismissible banner; a JS update already downloaded over the air offers a restart.
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const { status, info, dismiss } = useAppUpdate();
  const { isUpdatePending } = Updates.useUpdates();

  if (status === "required" && info) {
    return (
      <Centered>
        <View style={{ gap: spacing.md, padding: spacing.xl, alignItems: "center" }}>
          <Text variant="title">{tr("update.please")}</Text>
          <Text muted style={{ textAlign: "center" }}>
            {tr("update.unsupported")}
          </Text>
          <Button title={tr("update.openStore")} onPress={() => void Linking.openURL(info.store_url)} />
        </View>
      </Centered>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {status === "optional" && info ? (
        <Banner message={tr("update.newVersion")} action={tr("update.update")} onAction={() => void Linking.openURL(info.store_url)} onClose={dismiss} />
      ) : null}
      {isUpdatePending ? <Banner message={tr("update.ready")} action={tr("update.restart")} onAction={() => void Updates.reloadAsync()} /> : null}
      {children}
    </View>
  );

  function Banner({ message, action, onAction, onClose }: { message: string; action: string; onAction: () => void; onClose?: () => void }) {
    return (
      <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, paddingTop: spacing.xl, backgroundColor: t.card, borderBottomWidth: 1, borderBottomColor: t.border }}>
        <Text style={{ flex: 1 }}>{message}</Text>
        <Button title={action} onPress={onAction} />
        {onClose ? <Button title={tr("update.later")} variant="secondary" onPress={onClose} /> : null}
      </View>
    );
  }
}
