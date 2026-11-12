import { Linking, Pressable, View } from "react-native";

import { t as tr } from "@/i18n";
import { PRIVACY_URL, TERMS_URL } from "@/lib/config";
import { Text, spacing, useTheme } from "@/ui";

/** Privacy Policy and Terms of Use, as the stores require next to sign-up, subscriptions and health data. */
export function LegalLinks({ color }: { color?: string } = {}) {
  const t = useTheme();
  const link = (title: string, url: string) => (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)} hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}>
      <Text variant="caption" style={{ color: color ?? t.primary, textDecorationLine: "underline" }}>{title}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.lg, flexWrap: "wrap" }}>
      {link(tr("common.legal.privacy"), PRIVACY_URL)}
      {link(tr("common.legal.terms"), TERMS_URL)}
    </View>
  );
}
