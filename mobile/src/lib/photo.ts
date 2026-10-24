import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export type PickResult = { uri: string } | { error: string } | null;

const MAX_WIDTH = 1280; // plenty for food recognition, keeps uploads small and cheap

/** Opens the camera or the library, then downsizes to a JPEG. Returns null if cancelled. */
export async function pickMealPhoto(source: "camera" | "library"): Promise<PickResult> {
  const permission = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return { error: source === "camera" ? "Allow camera access in Settings to take a meal photo." : "Allow photo access in Settings to choose a meal photo." };
  }

  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8, allowsEditing: false };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;

  const asset = result.assets[0];
  const actions = asset.width > MAX_WIDTH ? [{ resize: { width: MAX_WIDTH } }] : [];
  const out = await ImageManipulator.manipulateAsync(asset.uri, actions, { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
  return { uri: out.uri };
}
