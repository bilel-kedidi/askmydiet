import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";

import { useSubscription } from "@/api/hooks";
import { t as tr } from "@/i18n";
import type { AdPlacement } from "@/lib/ads";
import { Text, spacing, useTheme } from "@/ui";

/**
 * An ad area for free plans. Renders nothing for premium users, in wellbeing mode, while the plan is loading, or
 * when ads are switched off on the server.
 *
 * No ad network is connected yet: in development this shows a labelled placeholder so layouts can be checked;
 * in release builds it renders nothing until an ad SDK (AdMob, which needs a development build) is wired in here.
 */
export function AdSlot({ placement }: { placement: AdPlacement }) {
  const t = useTheme();
  const router = useRouter();
  const { data } = useSubscription();

  if (!data?.ads_enabled) return null;
  if (!__DEV__) return null; // TODO: render the real banner for `placement` once the SDK is connected

  return (
    <View accessibilityLabel={tr("common.advertisement", { placement })} style={{ borderWidth: 1, borderStyle: "dashed", borderColor: t.border, borderRadius: 12, padding: spacing.md, gap: spacing.xs, alignItems: "center" }}>
      <Text variant="caption">{tr("common.adSpace")}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push("/paywall")}>
        <Text variant="caption" style={{ color: t.primary, fontWeight: "600" }}>{tr("common.removeAds")}</Text>
      </Pressable>
    </View>
  );
}
