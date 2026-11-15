import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useState, type ReactNode } from "react";
import { Image, Platform, Pressable, View, type ImageSourcePropType } from "react-native";

import { t as tr } from "@/i18n";
import { Card, Text, spacing, useTheme } from "@/ui";

export function StepHeader({ step, total, title, subtitle, onBack }: { step: number; total: number; title: string; subtitle?: string; onBack?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, height: 32 }}>
        <View style={{ width: 32 }}>
          {onBack ? (
            <Pressable accessibilityRole="button" accessibilityLabel={tr("onboarding.back")} onPress={onBack} hitSlop={12}>
              <Ionicons name="chevron-back" size={26} color={t.text as string} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: t.track, overflow: "hidden" }} accessibilityLabel={tr("common.stepOf", { step, total })}>
          <View style={{ width: `${(step / total) * 100}%`, height: "100%", borderRadius: 2, backgroundColor: t.selectedBorder }} />
        </View>
        <View style={{ width: 32 }} />
      </View>
      <View style={{ gap: spacing.xs, alignItems: "center" }}>
        <Text style={{ color: t.accentText, fontWeight: "700" }}>{tr("common.stepOf", { step, total })}</Text>
        <Text variant="title" style={{ textAlign: "center", fontSize: 26 }}>{title}</Text>
        {subtitle ? <Text muted style={{ textAlign: "center" }}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** A picture for an option: an icon tile, or real artwork via `image` (a require()d asset). */
function Picture({ icon, image, selected }: { icon?: IconName; image?: ImageSourcePropType; selected: boolean }) {
  const t = useTheme();
  if (image) return <Image source={image} style={{ width: 64, height: 64, borderRadius: 14 }} accessibilityIgnoresInvertColors />;
  if (!icon) return null;
  return (
    <View style={{ width: 64, height: 64, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: selected ? t.primary : t.track }}>
      <Ionicons name={icon} size={34} color={selected ? t.onPrimary : (t.text as string)} />
    </View>
  );
}

/** The round check at the end of a selectable row: an empty circle, or a blue one with a tick. */
export function Check({ selected }: { selected: boolean }) {
  const t = useTheme();
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: selected ? t.blue : t.card, borderWidth: selected ? 0 : 1, borderColor: t.border }}>
      {selected ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
    </View>
  );
}

export function OptionCard({ title, description, selected, onPress, badge, warning, children, icon, image }: {
  title: string; description?: string; selected: boolean; onPress: () => void; badge?: string; warning?: string | null; children?: ReactNode;
  icon?: IconName; image?: ImageSourcePropType;
}) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title} onPress={onPress}>
      <Card style={{ backgroundColor: selected ? t.tint : t.card, borderColor: selected ? t.selectedBorder : t.border, borderWidth: selected ? 1.5 : 1, borderRadius: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Picture icon={icon} image={image} selected={selected} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }}>
              <Text variant="heading" style={{ flex: 1 }}>{title}</Text>
              {badge ? (
                <View style={{ backgroundColor: t.selectedBorder, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Text variant="caption" style={{ color: "#FFFFFF", fontWeight: "600" }}>{badge}</Text>
                </View>
              ) : null}
            </View>
            {description ? <Text muted>{description}</Text> : null}
          </View>
          <Check selected={selected} />
        </View>
        {children}
        {warning ? <Text variant="caption" style={{ color: t.warn }}>{warning}</Text> : null}
      </Card>
    </Pressable>
  );
}

/** A compact choice with a round picture beside its title, such as female / male. */
export function ChoiceCard({ title, icon, selected, onPress }: { title: string; icon: IconName; selected: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title} onPress={onPress} style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 72, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 20, borderWidth: selected ? 1.5 : 1, borderColor: selected ? t.selectedBorder : t.border, backgroundColor: selected ? t.tint : t.bg }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: selected ? t.accentText : t.card }}>
          <Ionicons name={icon} size={28} color={selected ? "#FFFFFF" : t.accentText} />
        </View>
        <Text variant="heading" numberOfLines={1} style={{ flex: 1, color: selected ? t.text : t.muted }}>{title}</Text>
      </View>
    </Pressable>
  );
}

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function DateField({ label, value, onChange, error, maximumDate = new Date() }: {
  label: string; value: string; onChange: (iso: string) => void; error?: string; maximumDate?: Date;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const date = toDate(value);
  const picker = (
    <DateTimePicker
      value={date}
      mode="date"
      display={Platform.OS === "ios" ? "compact" : "default"}
      maximumDate={maximumDate}
      onChange={(_, d) => {
        setOpen(false);
        if (d) onChange(toISO(d));
      }}
    />
  );
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="caption">{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: t.card, borderColor: error ? t.danger : t.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, minHeight: 50 }}>
        {Platform.OS === "ios" ? <View style={{ flex: 1, flexDirection: "row" }}>{picker}</View> : (
          <>
            <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label}>
              <Text>{date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</Text>
            </Pressable>
            {open ? picker : null}
          </>
        )}
        <Ionicons name="calendar-outline" size={22} color={t.accentText as string} accessibilityElementsHidden importantForAccessibility="no" />
      </View>
      {error ? <Text variant="caption" style={{ color: t.danger }}>{error}</Text> : null}
    </View>
  );
}
