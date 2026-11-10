import { Text as RNText, View } from "react-native";

import { parseMarkdown, type Inline } from "@/lib/markdown";
import { Text } from "./index";
import { spacing } from "./theme";

const Runs = ({ runs }: { runs: Inline[] }) => <>{runs.map((r, i) => (r.bold ? <RNText key={i} style={{ fontWeight: "700" }}>{r.text}</RNText> : r.text))}</>;

/** Renders the coach's replies: bold, bullet and numbered lists, and tables as aligned rows. */
export function Markdown({ children, color }: { children: string; color?: string }) {
  const style = color ? { color } : undefined;
  return (
    <View style={{ gap: spacing.xs }}>
      {parseMarkdown(children).map((b, i) => {
        if (b.kind === "li") {
          return (
            <View key={i} style={{ flexDirection: "row", gap: spacing.xs }}>
              <Text style={style}>{b.marker}</Text>
              <Text style={[{ flex: 1 }, style]}><Runs runs={b.inline} /></Text>
            </View>
          );
        }
        if (b.kind === "row") {
          return (
            <View key={i} style={{ flexDirection: "row", gap: spacing.sm }}>
              {b.cells.map((c, j) => (
                <Text key={j} style={[{ flex: j === 0 ? 3 : 1, fontWeight: b.head ? "700" : "400", textAlign: j === 0 ? "left" : "right" }, style]}><Runs runs={c} /></Text>
              ))}
            </View>
          );
        }
        return <Text key={i} style={style}><Runs runs={b.inline} /></Text>;
      })}
    </View>
  );
}
