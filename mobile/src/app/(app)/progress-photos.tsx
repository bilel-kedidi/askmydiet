import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View, useWindowDimensions } from "react-native";

import { useDeleteProgressPhoto, useProgressPhotos } from "@/api/hooks";
import type { ProgressPhoto } from "@/api/types";
import { formatDay } from "@/lib/dates";
import { AuthImage } from "@/ui/AuthImage";
import { Button, Card, QueryState, Screen, Text, spacing } from "@/ui";

export default function ProgressPhotos() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const photos = useProgressPhotos();
  const del = useDeleteProgressPhoto();
  const { width } = useWindowDimensions();
  const list = photos.data?.data ?? []; // newest first
  const gutter = spacing.lg * 2;
  const half = (width - gutter - spacing.sm) / 2;
  const third = (width - gutter - spacing.sm * 2) / 3;

  const confirmDelete = (p: ProgressPhoto) =>
    Alert.alert(tr("screens.progressPhotos.deleteTitle"), formatDay(p.taken_on), [
      { text: tr("screens.cancel"), style: "cancel" }, { text: tr("screens.delete"), style: "destructive", onPress: () => del.mutate(p.id) },
    ]);

  return (
    <Screen>
      <Button title={tr("screens.progressPhotos.add")} onPress={() => router.push("/add-progress-photo")} />
      <QueryState loading={photos.isPending} error={photos.error} onRetry={photos.refetch} />
      {photos.data && list.length === 0 ? <Card><Text muted>{tr("screens.progressPhotos.empty")}</Text></Card> : null}

      {list.length >= 2 ? (
        <Card>
          <Text variant="heading">{tr("screens.progressPhotos.compare")}</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {[list[list.length - 1], list[0]].map((p) => (
              <View key={p.id} style={{ width: half, gap: spacing.xs }}>
                <AuthImage path={p.photo_path} style={{ width: half, height: half * 1.3, borderRadius: 10 }} />
                <Text variant="caption">{formatDay(p.taken_on)}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {list.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityHint={tr("screens.progressPhotos.hint")} onLongPress={() => confirmDelete(p)} style={{ width: third, gap: 2 }}>
            <AuthImage path={p.photo_path} style={{ width: third, height: third * 1.3, borderRadius: 8 }} />
            <Text variant="caption">{formatDay(p.taken_on)}</Text>
          </Pressable>
        ))}
      </View>
      {list.length ? <Text variant="caption">{tr("screens.progressPhotos.hint")}</Text> : null}
      <Text variant="caption">{tr("screens.progressPhotos.private")}</Text>
    </Screen>
  );
}
