import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Alert, FlatList, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCoachChats, useDeleteCoachChat } from "@/api/hooks";
import type { CoachChat } from "@/api/types";
import { QueryState, Text, spacing, useTheme } from "@/ui";

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
}

/** Past coach chats as a sheet: tap one to open it, trash to delete it. */
export function CoachHistory({ visible, activeId, onClose, onOpen, onDeleted }: {
  visible: boolean;
  /** The chat on screen, or null for the current one. */
  activeId: string | null;
  onClose: () => void;
  onOpen: (chat: CoachChat) => void;
  onDeleted: (id: string) => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const insets = useSafeAreaInsets();
  const chats = useCoachChats(visible);
  const del = useDeleteCoachChat();

  const confirmDelete = (chat: CoachChat) =>
    Alert.alert(tr("coachChats.deleteTitle"), tr("coachChats.deleteBody"), [
      { text: tr("screens.cancel"), style: "cancel" },
      { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(chat.id, { onSuccess: () => onDeleted(chat.id) }) },
    ]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel={tr("common.done")} onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }} />
      <View style={{ maxHeight: "70%", backgroundColor: t.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.lg }}>
          <Text variant="heading">{tr("coachChats.history")}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={tr("common.done")} onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={24} color={t.text} />
          </Pressable>
        </View>
        {chats.isPending || chats.error ? (
          <View style={{ padding: spacing.xl }}><QueryState loading={chats.isPending} error={chats.error} onRetry={chats.refetch} /></View>
        ) : (
          <FlatList
            data={chats.data?.data ?? []}
            keyExtractor={(c) => c.id}
            contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}
            ListEmptyComponent={<Text muted style={{ textAlign: "center", padding: spacing.xl }}>{tr("coachChats.empty")}</Text>}
            renderItem={({ item }) => {
              const open = activeId ? item.id === activeId : item.current;
              return (
                <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: t.card, borderColor: open ? t.primary : t.border, borderWidth: open ? 2 : 1, borderRadius: 16 }}>
                  <Pressable accessibilityRole="button" onPress={() => onOpen(item)} style={{ flex: 1, padding: spacing.md, gap: 2 }}>
                    <Text numberOfLines={1} style={{ fontWeight: "600" }}>{item.title || tr("coachChats.untitled")}</Text>
                    <Text variant="caption">{[when(item.last_message_at), item.current ? tr("coachChats.latest") : null].filter(Boolean).join(" · ")}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.delete")} onPress={() => confirmDelete(item)} hitSlop={8} style={{ padding: spacing.md }}>
                    <Ionicons name="trash-outline" size={20} color={t.muted} />
                  </Pressable>
                </View>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}
