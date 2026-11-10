import { FlexWidget, SvgWidget, TextWidget } from "react-native-android-widget";

import { t } from "@/i18n";
import { hoursLeft, type WidgetSnapshot } from "./snapshot";

const INK = "#0B1F17";
const ACCENT = "#66C79B";

/** Calories ring as an SVG string: the arc is today\'s intake against the target, the number is what is left (or the intake with no target). */
function kcalRing(consumed: number, target: number | null, unit: string): string {
  const r = 26;
  const c = 2 * Math.PI * r;
  const frac = target ? Math.min(consumed / target, 1) : 0;
  const over = !!target && consumed > target;
  const value = target ? Math.abs(target - consumed) : consumed;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 64 64">
<circle cx="32" cy="32" r="${r}" fill="none" stroke="#1E4D3A" stroke-width="7"/>
<circle cx="32" cy="32" r="${r}" fill="none" stroke="${over ? "#F59E0B" : ACCENT}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(frac * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)"/>
<text x="32" y="33" text-anchor="middle" font-size="13" font-weight="bold" fill="#FFFFFF">${value.toLocaleString()}</text>
<text x="32" y="44" text-anchor="middle" font-size="8" fill="#9FB8AC">${unit}</text>
</svg>`;
}

/** The Android home-screen widget: fasting countdown, today's calories, and one-tap water and meal buttons. */
export function QuickWidget({ snap }: { snap: WidgetSnapshot }) {
  const left = snap.fast ? hoursLeft(snap.fast.goalAt) : null;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ width: "match_parent", height: "match_parent", backgroundColor: INK, borderRadius: 24, padding: 14, flexDirection: "column", justifyContent: "space-between" }}
    >
      {/* The widget tree builder has no Fragment support, so the signed-in content is a plain array. */}
      {snap.signedIn ? (
        [
          <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>
            <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: "askmydiet:///fasting" }} style={{ flex: 1, flexDirection: "column" }}>
              <TextWidget text={snap.fast ? `${snap.labels.fasting} · ${snap.fast.label}` : snap.labels.fasting} style={{ fontSize: 12, color: "#9FB8AC" }} />
              <TextWidget
                text={snap.fast ? (left ? t("fasting.left", { time: left }) : snap.labels.goalReached) : snap.labels.idle}
                style={{ fontSize: 22, fontWeight: "700", color: "#FFFFFF" }}
              />
              {snap.fast ? <TextWidget text={snap.fast.endsAt} style={{ fontSize: 12, color: ACCENT }} /> : null}
              <TextWidget text={snap.water.text} style={{ fontSize: 12, color: "#FFFFFF" }} />
            </FlexWidget>
            <SvgWidget svg={kcalRing(snap.kcal.consumed, snap.kcal.target, snap.labels.kcal)} style={{ width: 72, height: 72 }} />
          </FlexWidget>,

          <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: "space-between" }}>
            <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: "askmydiet:///add-meal" }} style={{ flex: 1, backgroundColor: ACCENT, borderRadius: 999, paddingVertical: 8, alignItems: "center" }}>
              <TextWidget text={`+ ${snap.labels.logMeal}`} style={{ fontSize: 13, fontWeight: "700", color: INK }} />
            </FlexWidget>
          </FlexWidget>
        ]
      ) : (
        <TextWidget text="AskMyDiet" style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }} />
      )}
    </FlexWidget>
  );
}
