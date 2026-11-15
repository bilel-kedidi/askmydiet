import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput } from "react-native";

import { Text, useTheme } from "@/ui";

/**
 * The big number above a ruler. Tap it to type an exact value; the ruler follows once you are done (committing on every
 * keystroke would fight the ruler, which rewrites the value as it scrolls). `onCommit` gets the raw text, so the caller
 * decides how to parse and validate it.
 */
export function ValueInput({ value, unit, accessibilityLabel, onCommit }: { value: string; unit: string; accessibilityLabel: string; onCommit: (text: string) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);

  const finish = () => {
    setEditing(false);
    const cleaned = text.trim().replace(",", ".");
    if (cleaned && Number.isFinite(Number(cleaned))) onCommit(cleaned);
  };

  if (editing) {
    return (
      <TextInput
        autoFocus
        accessibilityLabel={accessibilityLabel}
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        selectTextOnFocus
        maxLength={5}
        onBlur={finish}
        onSubmitEditing={finish}
        returnKeyType="done"
        style={{ minWidth: 72, textAlign: "right", fontSize: 18, fontWeight: "600", color: t.accentText, borderBottomWidth: 1, borderBottomColor: t.accentText, paddingVertical: 2 }}
      />
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel}: ${value} ${unit}`}
      accessibilityHint={tr("onboarding.typeValue")}
      onPress={() => { setText(value); setEditing(true); }}
      hitSlop={10}
    >
      <Text variant="heading" style={{ color: t.accentText, textDecorationLine: "underline", textDecorationStyle: "dotted" }}>{value || "—"} {unit}</Text>
    </Pressable>
  );
}
