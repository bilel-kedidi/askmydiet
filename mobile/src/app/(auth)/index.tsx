import { Redirect } from "expo-router";

// Signed-out users land on "/"; the signed-in "/" (Today) is guarded away from them.
export default function AuthIndex() {
  return <Redirect href="/login" />;
}
