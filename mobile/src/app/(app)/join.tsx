import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { useInvitePreview, useJoinCoach } from "@/api/hooks";
import { errorMessage } from "@/lib/forms";
import { parseInviteToken } from "@/lib/invite";
import { Button, ButtonRow, Card, ErrorText, QueryState, Screen, Text } from "@/ui";

/** Scan a nutritionist's QR code (or arrive from it via coachdiet://join?token=...), then agree before anything is shared. */
export default function Join() {
  const { t: tr } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const [token, setToken] = useState<string | null>(typeof params.token === "string" ? params.token : null);
  const [rejected, setRejected] = useState(false);
  const [camera, requestCamera] = useCameraPermissions();
  const preview = useInvitePreview(token);
  const join = useJoinCoach();

  const onScan = (data: string) => {
    const found = parseInviteToken(data);
    setRejected(!found);
    if (found) setToken(found);
  };

  if (token) {
    const name = preview.data?.nutritionist.name;
    return (
      <Screen>
        <QueryState loading={preview.isPending} error={preview.error} />
        {name ? (
          <Card>
            <Text variant="heading">{tr("coachLink.invitedBy", { name })}</Text>
            <Text>{tr("coachLink.consent", { name })}</Text>
          </Card>
        ) : null}
        {join.error ? <ErrorText>{errorMessage(join.error)}</ErrorText> : null}
        <ButtonRow>
          {name ? <Button title={tr("coachLink.accept")} loading={join.isPending} onPress={() => join.mutate(token, { onSuccess: () => router.back() })} /> : null}
          <Button title={preview.error ? tr("coachLink.scanAgain") : tr("coachLink.cancel")} variant="secondary" onPress={() => (preview.error ? setToken(null) : router.back())} />
        </ButtonRow>
      </Screen>
    );
  }

  return (
    <Screen>
      {camera?.granted ? (
        <>
          <View style={{ height: 320, borderRadius: 14, overflow: "hidden" }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => onScan(data)}
              accessibilityLabel={tr("coachLink.scanHint")}
            />
          </View>
          <Text muted>{tr("coachLink.scanHint")}</Text>
          {rejected ? <ErrorText>{tr("coachLink.invalidQr")}</ErrorText> : null}
        </>
      ) : (
        <>
          <Card><Text muted>{tr("coachLink.cameraNeeded")}</Text></Card>
          <Button title={tr("coachLink.allowCamera")} onPress={() => void requestCamera()} />
        </>
      )}
    </Screen>
  );
}
