import { Ionicons } from "@expo/vector-icons";
import { useRouter, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, View } from "react-native";

import { useDashboard, usePromo, useSubscription } from "@/api/hooks";
import { Button, Text, gradient, spacing } from "@/ui";

const DARK = "#14201B";
const BENEFITS = ["b1", "b2", "b3", "b4"] as const;

// Once per app launch: a module-level flag survives screen remounts but resets when the app restarts.
let handled = false;

/**
 * Every time a free user opens the app they are invited to join Premium. It waits for a live admin promo (that has its own
 * popup) and for screens that already pitch Premium (the post-onboarding offer, the paywall), never interrupts wellbeing
 * mode, and can always be dismissed with "Not now".
 */
export function PremiumInvite() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const sub = useSubscription().data;
  const promo = usePromo();
  const dash = useDashboard().data;
  const [open, setOpen] = useState(false);

  // A screen that is already selling Premium counts as this launch's pitch.
  useEffect(() => {
    if (/^\/(promo|paywall|onboarding)/.test(pathname)) handled = true;
  }, [pathname]);

  const ready = !!sub && !promo.isPending && !!dash;
  const eligible = ready && !sub.premium && sub.upgrade_available && !dash.wellbeing_mode && !promo.data?.promo;

  useEffect(() => {
    if (handled || !eligible) return;
    // A short pause so it doesn't land on top of the first screen while it is still drawing.
    const id = setTimeout(() => {
      if (handled) return;
      handled = true;
      setOpen(true);
    }, 1200);
    return () => clearTimeout(id);
  }, [eligible]);

  const accept = () => {
    setOpen(false);
    router.push("/promo");
  };

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "center", padding: spacing.lg }}>
        <View style={{ backgroundColor: DARK, borderRadius: 28, overflow: "hidden" }}>
          <View style={{ height: 130, backgroundColor: gradient.mid, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="sparkles" size={56} color={DARK} />
            <Pressable accessibilityRole="button" accessibilityLabel={tr("promo.skip")} onPress={() => setOpen(false)} hitSlop={10}
              style={{ position: "absolute", top: spacing.md, right: spacing.md, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={{ padding: spacing.xl, gap: spacing.md }}>
            <Text style={{ color: gradient.mid, textAlign: "center", fontWeight: "700" }}>{tr("promo.tag")}</Text>
            <Text variant="heading" style={{ color: "#FFFFFF", textAlign: "center", fontSize: 22, lineHeight: 28, fontWeight: "700" }}>{tr("promo.title")}</Text>
            <View style={{ gap: spacing.sm }}>
              {BENEFITS.map((b) => (
                <View key={b} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Ionicons name="checkmark-circle" size={20} color={gradient.mid} />
                  <Text style={{ flex: 1, color: "rgba(255,255,255,0.85)" }}>{tr(`promo.${b}`)}</Text>
                </View>
              ))}
            </View>
            <Button title={tr("premiumInvite.cta")} onPress={accept} />
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={{ alignItems: "center", paddingVertical: spacing.sm }}>
              <Text style={{ color: "rgba(255,255,255,0.7)" }}>{tr("promo.skip")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
