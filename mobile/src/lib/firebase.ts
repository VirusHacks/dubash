import { getApps } from "@react-native-firebase/app";
import { getAuth, onAuthStateChanged, type User } from "@react-native-firebase/auth";

/** False when the app was built without mobile/google-services.json. */
export function isFirebaseConfigured(): boolean {
  try {
    return getApps().length > 0;
  } catch {
    return false;
  }
}

let firstAuthState: Promise<User | null> | null = null;

/** Resolves once Firebase has restored (or not) the signed-in user — needed on cold start. */
export function waitForAuth(): Promise<User | null> {
  if (!isFirebaseConfigured()) return Promise.resolve(null);
  firstAuthState ??= new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(getAuth(), (user) => {
      unsubscribe();
      resolve(user);
    });
  });
  return firstAuthState;
}
