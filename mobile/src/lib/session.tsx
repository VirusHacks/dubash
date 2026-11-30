import AsyncStorage from "@react-native-async-storage/async-storage";
import { getAuth, onAuthStateChanged, signOut, type User } from "@react-native-firebase/auth";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { registerPushToken } from "../call/callController";
import { api, ApiError, type Profile } from "./api";
import { isFirebaseConfigured } from "./firebase";
import { signOutGoogle } from "./googleAuth";

const PERMS_KEY = "dubash.permissionsDone";

interface Session {
  firebaseOk: boolean;
  ready: boolean;
  user: User | null;
  /** undefined = loading, null = not created yet */
  profile: Profile | null | undefined;
  profileError: string | null;
  permissionsDone: boolean;
  setProfile(p: Profile): void;
  refreshProfile(): Promise<void>;
  markPermissionsDone(): Promise<void>;
  signOutUser(): Promise<void>;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const firebaseOk = isFirebaseConfigured();
  const [ready, setReady] = useState(!firebaseOk);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [permissionsDone, setPermissionsDone] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(PERMS_KEY).then((v) => setPermissionsDone(v === "1"));
    if (!firebaseOk) return;
    return onAuthStateChanged(getAuth(), (u) => {
      setUser(u);
      setProfile(u ? undefined : null);
      setReady(true);
    });
  }, [firebaseOk]);

  const refreshProfile = useCallback(async () => {
    setProfileError(null);
    try {
      setProfile(await api.me());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setProfile(null);
      else setProfileError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (user) void Promise.resolve().then(refreshProfile);
  }, [user, refreshProfile]);

  // Once we have a profile, make sure the server can ring this phone.
  useEffect(() => {
    if (profile) registerPushToken();
  }, [profile]);

  const value: Session = {
    firebaseOk,
    ready,
    user,
    profile,
    profileError,
    permissionsDone,
    setProfile,
    refreshProfile,
    markPermissionsDone: async () => {
      await AsyncStorage.setItem(PERMS_KEY, "1");
      setPermissionsDone(true);
    },
    signOutUser: async () => {
      await signOutGoogle();
      await signOut(getAuth());
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside SessionProvider");
  return s;
}
