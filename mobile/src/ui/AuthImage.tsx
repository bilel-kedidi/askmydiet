import { Image, type ImageStyle, type StyleProp } from "react-native";

import { getToken } from "@/api/client";
import { API_URL } from "@/lib/config";

/** Shows a private server image (e.g. a meal photo): the request carries the bearer token, there is no public URL. */
export function AuthImage({ path, style }: { path: string; style?: StyleProp<ImageStyle> }) {
  return <Image source={{ uri: `${API_URL}${path}`, headers: { Authorization: `Bearer ${getToken() ?? ""}` } }} style={style} accessibilityIgnoresInvertColors />;
}
