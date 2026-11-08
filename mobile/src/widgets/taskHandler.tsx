import type { WidgetTaskHandlerProps } from "react-native-android-widget";

import { QuickWidget } from "./QuickWidget";
import { addWaterFromWidget, refreshSnapshot } from "./refresh";

/** Runs in the background when the widget is added, resized, refreshed on its timer, or one of its buttons is tapped. */
export async function widgetTaskHandler({ widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  if (widgetAction === "WIDGET_DELETED") return;
  if (widgetAction === "WIDGET_CLICK" && clickAction === "ADD_WATER") {
    try {
      await addWaterFromWidget(Number(clickActionData?.ml));
    } catch {
      // draw the unchanged numbers; the tap can be repeated
    }
  }
  renderWidget(<QuickWidget snap={await refreshSnapshot()} />);
}
