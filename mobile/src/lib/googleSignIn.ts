import { GoogleSignin } from "@react-native-google-signin/google-signin";

import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "@/lib/config";

/** The person closed the Google sheet; not an error worth showing. */
export class GoogleSignInCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "GoogleSignInCancelled";
  }
}

let configured = false;

/** Opens the native Google account picker and returns the ID token the API verifies. */
export async function getGoogleIdToken(): Promise<string> {
  if (!configured) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID });
    configured = true;
  }
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  if (result.type !== "success") throw new GoogleSignInCancelled();
  const token = result.data.idToken;
  if (!token) throw Object.assign(new Error("Google did not return an ID token"), { code: "no_id_token" });
  // Forget the cached Google account so the next sign-in always offers the account picker.
  void GoogleSignin.signOut().catch(() => {});
  return token;
}
