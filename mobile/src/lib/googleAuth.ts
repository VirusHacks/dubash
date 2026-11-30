import { getAuth, GoogleAuthProvider, signInWithCredential } from "@react-native-firebase/auth";
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from "@react-native-google-signin/google-signin";
import Constants from "expo-constants";

const webClientId = Constants.expoConfig?.extra?.googleWebClientId as string | undefined;

/** False until Google sign-in is enabled in Firebase and google-services.json is re-downloaded. */
export const googleConfigured = Boolean(webClientId);

let configured = false;
function ensureConfigured() {
  if (!configured) {
    GoogleSignin.configure({ webClientId });
    configured = true;
  }
}

/** Google account picker -> Firebase session. Resolves false if the user backed out. */
export async function signInWithGoogle(): Promise<boolean> {
  ensureConfigured();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res) || !res.data.idToken) return false;
    await signInWithCredential(getAuth(), GoogleAuthProvider.credential(res.data.idToken));
    return true;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return false;
    throw e;
  }
}

export async function signOutGoogle() {
  if (!googleConfigured) return;
  ensureConfigured();
  await GoogleSignin.signOut().catch(() => {});
}
