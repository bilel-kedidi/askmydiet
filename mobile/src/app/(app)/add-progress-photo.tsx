import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Image } from "react-native";

import { useUploadProgressPhoto } from "@/api/hooks";
import { errorMessage } from "@/lib/forms";
import { pickMealPhoto } from "@/lib/photo";
import { Button, ButtonRow, Card, ErrorText, Screen, Text, TextField } from "@/ui";

export default function AddProgressPhoto() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const upload = useUploadProgressPhoto();
  const [uri, setUri] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const pick = async (source: "camera" | "library") => {
    setError(null);
    try {
      const r = await pickMealPhoto(source);
      if (!r) return;
      if ("error" in r) return setError(r.error);
      setUri(r.uri);
    } catch {
      setError(tr("screens.progressPhotos.photoFail"));
    }
  };

  return (
    <Screen footer={<Button title={tr("screens.progressPhotos.save")} disabled={!uri} loading={upload.isPending} onPress={() => uri && upload.mutate({ photoUri: uri, note }, { onSuccess: () => router.back() })} />}>
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: 320, borderRadius: 14 }} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Card><Text muted>{tr("screens.progressPhotos.empty")}</Text></Card>}
      <ButtonRow>
        <Button title={tr("screens.progressPhotos.takePhoto")} variant={uri ? "secondary" : "primary"} onPress={() => pick("camera")} />
        <Button title={tr("screens.progressPhotos.choosePhoto")} variant="secondary" onPress={() => pick("library")} />
      </ButtonRow>
      <TextField label={tr("screens.progressPhotos.note")} value={note} onChangeText={setNote} maxLength={200} autoCapitalize="sentences" />
      <Text variant="caption">{tr("screens.progressPhotos.private")}</Text>
      <ErrorText>{error ?? (upload.error ? errorMessage(upload.error) : null)}</ErrorText>
    </Screen>
  );
}
