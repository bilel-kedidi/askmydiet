import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { Image, Linking, Modal, Pressable, View } from "react-native";

import { usePromo, useSubscription } from "@/api/hooks";
import { formatCountdown, secondsLeft } from "@/lib/promo";
import { Button, Text, gradient, spacing } from "@/ui";

const DARK = "#14201B";

// One popup per app launch and promo: a module-level set survives screen remounts but resets when the app restarts.
const shown = new Set<string>();

/** The admin-created offer as a countdown popup, for free (and trial) users when the app opens. */
export function PromoPopup() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const sub = useSubscription().data;
  const query = usePromo();
  const promo = query.data?.promo ?? null;
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(0);

  // Server clock minus phone clock, so the countdown is right even when the phone's time is off.
  const offset = useMemo(() => (query.data ? Date.parse(query.data.server_time) - Date.now() : 0), [query.data]);
  const eligible = !!promo && !!sub && sub.upgrade_available;

  useEffect(() => {
    if (eligible && promo && !shown.has(promo.id) && secondsLeft(promo.ends_at, offset) > 0) {
      shown.add(promo.id);
      setOpen(true);
    }
  }, [eligible, promo, offset]);

  useEffect(() => {
    if (!open || !promo) return;
    const tick = () => {
      const s = secondsLeft(promo.ends_at, offset);
      setLeft(s);
      if (s <= 0) setOpen(false);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [open, promo, offset]);

  if (!promo) return null;

  const accept = () => {
    setOpen(false);
    if (promo.cta_url) void Linking.openURL(promo.cta_url).catch(() => {});
    else router.push("/promo");
  };

  const hasPrice = !!(promo.plan_label || promo.price_label);
  const light = "#FFFFFF";

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "center", padding: spacing.lg }}>
        <View style={{ backgroundColor: DARK, borderRadius: 28, overflow: "hidden" }}>
          <View style={{ height: 190, backgroundColor: gradient.mid, alignItems: "center", justifyContent: "center" }}>
            {promo.image_url ? (
              <Image source={{ uri: promo.image_url }} resizeMode="cover" style={{ width: "100%", height: "100%" }} accessibilityIgnoresInvertColors />
            ) : (
              <Ionicons name="gift-outline" size={72} color={DARK} />
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={tr("common.notNow")} onPress={() => setOpen(false)} hitSlop={10}
              style={{ position: "absolute", top: spacing.md, right: spacing.md, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={20} color={light} />
            </Pressable>
          </View>

          <View style={{ padding: spacing.xl, gap: spacing.md, alignItems: "center" }}>
            <Text variant="heading" style={{ color: light, textAlign: "center", fontSize: 22, lineHeight: 28, fontWeight: "700" }}>{promo.title}</Text>
            {promo.body ? <Text style={{ color: "rgba(255,255,255,0.78)", textAlign: "center" }}>{promo.body}</Text> : null}

            <View style={{ alignItems: "center", backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}>
              <Text variant="caption" style={{ color: "rgba(255,255,255,0.7)" }}>{tr("promoOffer.endsIn")}</Text>
              <Text accessibilityLabel={formatCountdown(left)} style={{ color: gradient.mid, fontSize: 22, lineHeight: 28, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{formatCountdown(left)}</Text>
            </View>

            {hasPrice ? (
              <View style={{ alignSelf: "stretch", overflow: "hidden", borderRadius: 18, backgroundColor: "rgba(102,199,155,0.16)", borderWidth: 1.5, borderColor: gradient.mid, padding: spacing.lg, gap: 2 }}>
                {promo.plan_label ? <Text style={{ color: gradient.mid, fontSize: 15, lineHeight: 20, fontWeight: "600", paddingRight: promo.badge ? 64 : 0 }}>{promo.plan_label}</Text> : null}
                <View style={{ flexDirection: "row", alignItems: "baseline", columnGap: spacing.md }}>
                  {promo.price_label ? <Text style={{ color: light, fontSize: 24, lineHeight: 32, fontWeight: "700" }}>{promo.price_label}</Text> : null}
                  {promo.old_price_label ? <Text style={{ color: "rgba(255,255,255,0.55)", fontSize: 15, lineHeight: 20, fontWeight: "400", textDecorationLine: "line-through" }}>{promo.old_price_label}</Text> : null}
                </View>
                {promo.badge ? (
                  <View style={{ position: "absolute", top: 0, right: 0, backgroundColor: gradient.to, borderBottomLeftRadius: 16, paddingHorizontal: 14, paddingVertical: 6 }}>
                    <Text style={{ color: DARK, fontSize: 14, lineHeight: 18, fontWeight: "700" }}>{promo.badge}</Text>
                  </View>
                ) : null}
              </View>
            ) : promo.badge ? (
              <Text style={{ color: gradient.to, fontWeight: "800", fontSize: 28 }}>{promo.badge}</Text>
            ) : null}

            <View style={{ alignSelf: "stretch" }}>
              <Button title={promo.cta_label || tr("promoOffer.cta")} onPress={accept} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
