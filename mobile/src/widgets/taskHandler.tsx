import type { WidgetTaskHandlerProps } from "react-native-android-widget";

import { QuickWidget } from "./QuickWidget";
import { refreshSnapshot } from "./refresh";

/** Runs in the background when the widget is added, resized or refreshed on its timer. */
export async function widgetTaskHandler({ widgetAction, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  if (widgetAction === "WIDGET_DELETED") return;
  renderWidget(<QuickWidget snap={await refreshSnapshot()} />);
}
