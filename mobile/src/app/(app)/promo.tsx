import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { Alert, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { useSubscription } from "@/api/hooks";
import { errorMessage } from "@/lib/forms";
import { perMonth, savingsPercent } from "@/purchases/pricing";
import { buy, loadPlans, PurchaseCancelled, purchasesAvailable, restore, type Plan } from "@/purchases";
import { waitForPremium } from "@/purchases/confirm";
import { Button, ErrorText, Text, gradient, spacing } from "@/ui";
import { LegalLinks } from "@/ui/LegalLinks";

const INK = "#0B1F17";
const BENEFITS = ["b1", "b2", "b3", "b4"] as const;
const ICONS = ["timer-outline", "chatbubble-ellipses-outline", "camera-outline", "notifications-outline"] as const;

/** Soft glowing blobs behind the hero, drawn once as vector art so it stays crisp at any size. */
function Hero({ width }: { width: number }) {
  return (
    <Svg width={width} height={260} style={{ position: "absolute", top: 0 }}>
      <Defs>
        <LinearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#123B2B" />
          <Stop offset="1" stopColor={INK} />
        </LinearGradient>
        <LinearGradient id="glow" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={gradient.from} stopOpacity="0.55" />
          <Stop offset="1" stopColor={gradient.mid} stopOpacity="0.15" />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={260} fill="url(#bg)" />
      <Circle cx={width * 0.82} cy={70} r={110} fill="url(#glow)" />
      <Circle cx={width * 0.12} cy={210} r={70} fill={gradient.to} opacity={0.12} />
    </Svg>
  );
}

/** A full-screen Premium pitch: what you get, the store's real plans and prices, one big Continue button. */
export default function Promo() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  // Opened right after onboarding there is no screen underneath to go back to: leaving goes to the dashboard.
  const { from } = useLocalSearchParams<{ from?: string }>();
  const leave = () => (from === "onboarding" ? router.replace("/") : router.back());
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const s = useSubscription().data;
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [picked, setPicked] = useState(0);
  const [busy, setBusy] = useState<"buy" | "restore" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(390);

  useEffect(() => {
    if (!purchasesAvailable()) return setPlans([]);
    loadPlans().then(setPlans).catch(() => setPlans([]));
  }, []);

  // Already Premium (say, after restoring): nothing to sell.
  useEffect(() => {
    if (s?.premium && !s.trial) leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.premium, s?.trial]);

  const done = async (ok: boolean) => {
    await qc.invalidateQueries();
    if (ok) {
      Alert.alert(tr("paywall.welcome"), tr("paywall.active"));
      leave();
    } else Alert.alert(tr("paywall.almost"), tr("paywall.stillConfirming"));
  };

  const run = async (kind: "buy" | "restore", fn: () => Promise<void>) => {
    setError(null);
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof PurchaseCancelled)) setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const plan = plans?.[picked];
  const isYear = (p: Plan) => p.pkg.product.subscriptionPeriod === "P1Y";
  const priced = (plans ?? []).map((p) => ({ price: p.pkg.product.price, period: p.pkg.product.subscriptionPeriod }));
  const money = (p: Plan, amount: number) => {
    try {
      return new Intl.NumberFormat(i18n.language, { style: "currency", currency: p.pkg.product.currencyCode }).format(amount);
    } catch {
      return amount.toFixed(2);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: INK }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Hero width={width} />
      <Pressable accessibilityRole="button" accessibilityLabel={tr("promo.skip")} onPress={leave} hitSlop={12}
        style={{ position: "absolute", top: insets.top + spacing.sm, right: spacing.lg, zIndex: 2, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="close" size={22} color="#FFFFFF" />
      </Pressable>

      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + 56, paddingBottom: spacing.xl, gap: spacing.lg }}>
        <View style={{ alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.16)", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Text variant="caption" style={{ color: "#FFFFFF", fontWeight: "700" }}>{tr("promo.tag")}</Text>
        </View>
        <Text variant="title" style={{ color: "#FFFFFF", fontSize: 34, lineHeight: 40 }}>{tr("promo.title")}</Text>
        <Text style={{ color: "rgba(255,255,255,0.78)" }}>{tr("promo.subtitle")}</Text>
        {s?.sponsor_expired_by ? <Text style={{ color: gradient.to, fontWeight: "600" }}>{tr("coachLink.sponsorExpired", { name: s.sponsor_expired_by })}</Text> : null}

        <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
          {BENEFITS.map((b, i) => (
            <View key={b} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: "rgba(102,199,155,0.2)", alignItems: "center", justifyContent: "center" }}>
                <Ionicons name={ICONS[i]} size={20} color={gradient.mid} />
              </View>
              <Text style={{ color: "#FFFFFF", flex: 1 }}>{tr(`promo.${b}`)}</Text>
            </View>
          ))}
        </View>

        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          {(plans ?? []).map((p, i) => {
            const on = i === picked;
            return (
              <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPicked(i)}
                style={{ borderRadius: 20, borderWidth: 2, borderColor: on ? gradient.mid : "rgba(255,255,255,0.18)", backgroundColor: on ? "rgba(102,199,155,0.14)" : "rgba(255,255,255,0.05)", padding: spacing.lg, gap: 2 }}>
                {isYear(p) ? (
                  <View style={{ position: "absolute", top: -11, right: 16, backgroundColor: gradient.to, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                    <Text variant="caption" style={{ color: INK, fontWeight: "800" }}>{tr("promo.bestValue")}</Text>
                  </View>
                ) : null}
                <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "700" }}>{tr("paywall.price", { price: p.price, period: p.period })}</Text>
                {isYear(p) && perMonth(priced[i]) !== null ? <Text style={{ color: "rgba(255,255,255,0.78)" }}>{tr("pitch.perMonth", { amount: money(p, perMonth(priced[i])!) })}</Text> : null}
                {savingsPercent(priced[i], priced) ? <Text style={{ color: gradient.mid, fontWeight: "700" }}>{tr("pitch.save", { pct: savingsPercent(priced[i], priced) })}</Text> : null}
                {p.trial ? <Text style={{ color: gradient.mid }}>{p.trial}</Text> : null}
              </Pressable>
            );
          })}
        </View>
        {plans && plans.length === 0 ? <Text variant="caption" style={{ color: "rgba(255,255,255,0.7)" }}>{tr("paywall.unavailable")}</Text> : null}
        <ErrorText>{error}</ErrorText>
      </ScrollView>

      <View style={{ padding: spacing.xl, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.md }}>
        <Button title={tr("promo.cta")} loading={busy === "buy"} disabled={!plan || busy !== null}
          onPress={() => plan && void run("buy", async () => { await buy(plan); await done(await waitForPremium()); })} />
        <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.xl }}>
          <Pressable accessibilityRole="button" onPress={leave} hitSlop={8}><Text variant="caption" style={{ color: "rgba(255,255,255,0.7)" }}>{tr("promo.skip")}</Text></Pressable>
          {plans && plans.length > 0 ? (
            <Pressable accessibilityRole="button" disabled={busy !== null} hitSlop={8}
              onPress={() => void run("restore", async () => {
                if (await restore()) await done(await waitForPremium());
                else Alert.alert(tr("paywall.nothingToRestore"), tr("paywall.nothingToRestoreBody"));
              })}>
              <Text variant="caption" style={{ color: "rgba(255,255,255,0.7)" }}>{tr("paywall.restore")}</Text>
            </Pressable>
          ) : null}
        </View>
        <Text variant="caption" style={{ color: "rgba(255,255,255,0.7)", textAlign: "center" }}>{tr("promo.note")}</Text>
        <Text variant="caption" style={{ color: "rgba(255,255,255,0.55)", textAlign: "center" }}>{tr(Platform.OS === "ios" ? "paywall.legalIos" : "paywall.legalAndroid")}</Text>
        <LegalLinks />
      </View>
    </View>
  );
}
