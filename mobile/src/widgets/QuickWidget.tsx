import { FlexWidget, TextWidget } from "react-native-android-widget";

import { t } from "@/i18n";
import { hoursLeft, type WidgetSnapshot } from "./snapshot";

const INK = "#0B1F17";
const ACCENT = "#66C79B";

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
          <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: "askmydiet:///fasting" }} style={{ width: "match_parent", flexDirection: "column" }}>
            <TextWidget text={snap.fast ? `${snap.labels.fasting} · ${snap.fast.label}` : snap.labels.fasting} style={{ fontSize: 12, color: "#9FB8AC" }} />
            <TextWidget
              text={snap.fast ? (left ? t("fasting.left", { time: left }) : snap.labels.goalReached) : snap.labels.idle}
              style={{ fontSize: 22, fontWeight: "700", color: "#FFFFFF" }}
            />
            {snap.fast ? <TextWidget text={snap.fast.endsAt} style={{ fontSize: 12, color: ACCENT }} /> : null}
          </FlexWidget>,

          <TextWidget
            text={`${snap.kcal.consumed.toLocaleString()}${snap.kcal.target ? ` / ${snap.kcal.target.toLocaleString()}` : ""} ${snap.labels.kcal}  ·  ${snap.water.text}`}
            style={{ fontSize: 12, color: "#FFFFFF" }}
          />,

          <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: "space-between" }}>
            {snap.presets.map((p) => (
              <FlexWidget key={p.ml} clickAction="ADD_WATER" clickActionData={{ ml: p.ml }} style={{ flex: 1, marginRight: 6, backgroundColor: "#1E4D3A", borderRadius: 999, paddingVertical: 8, alignItems: "center" }}>
                <TextWidget text={p.label} style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }} />
              </FlexWidget>
            ))}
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
