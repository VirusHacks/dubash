import { getPermissionsAsync, requestPermissionsAsync } from "expo-contacts";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, PermissionsAndroid, Platform, StyleSheet, Text, View } from "react-native";
import { Body, Button, Screen, Title } from "../components/ui";
import { colors, fonts } from "../theme";
import { useSession } from "../lib/session";

type Key = "contacts" | "mic" | "camera" | "notifications";

const ITEMS: { key: Key; title: string; why: string }[] = [
  { key: "contacts", title: "Contacts", why: "To show which of your contacts are on Dubash. Numbers are hashed on your phone, never stored." },
  { key: "mic", title: "Microphone", why: "So the other person hears you — in their language." },
  { key: "camera", title: "Camera", why: "For video calls. You can keep it off." },
  { key: "notifications", title: "Notifications", why: "So your phone rings when someone calls, even when Dubash is closed." },
];

const ANDROID_PERM: Record<Exclude<Key, "contacts">, string> = {
  mic: PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  camera: PermissionsAndroid.PERMISSIONS.CAMERA,
  notifications: PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
};

async function check(key: Key): Promise<boolean> {
  if (key === "contacts") return (await getPermissionsAsync()).status === "granted";
  if (key === "notifications" && Number(Platform.Version) < 33) return true; // granted at install before Android 13
  return PermissionsAndroid.check(ANDROID_PERM[key] as never);
}

async function request(key: Key): Promise<boolean> {
  if (key === "contacts") return (await requestPermissionsAsync()).status === "granted";
  if (key === "notifications" && Number(Platform.Version) < 33) return true;
  return (await PermissionsAndroid.request(ANDROID_PERM[key] as never)) === "granted";
}

export default function Permissions() {
  const s = useSession();
  const [granted, setGranted] = useState<Record<Key, boolean>>({
    contacts: false, mic: false, camera: false, notifications: false,
  });

  const refresh = useCallback(async () => {
    const entries = await Promise.all(ITEMS.map(async (i) => [i.key, await check(i.key)] as const));
    setGranted(Object.fromEntries(entries) as Record<Key, boolean>);
  }, []);
  useEffect(() => {
    // Defer to a microtask: state is only set after the async checks finish.
    void Promise.resolve().then(refresh);
  }, [refresh]);

  async function allowAll() {
    for (const i of ITEMS) if (!granted[i.key]) await request(i.key);
    await refresh();
  }

  async function done() {
    await s.markPermissionsDone();
    router.replace("/");
  }

  return (
    <Screen>
      <Title>Before your first call</Title>
      {ITEMS.map((i) => (
        <View key={i.key} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{i.title}</Text>
            <Text style={styles.why}>{i.why}</Text>
          </View>
          <Text style={[styles.state, granted[i.key] && { color: colors.accept }]}>
            {granted[i.key] ? "Allowed" : "Not yet"}
          </Text>
        </View>
      ))}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>Full-screen calls</Text>
          <Text style={styles.why}>
            Android 14+: lets a call ring on the lock screen like WhatsApp. Turn on “Full screen
            notifications” for Dubash in settings.
          </Text>
        </View>
        <Text style={styles.link} onPress={() => Linking.openSettings()}>Settings</Text>
      </View>
      <Button label="Allow" onPress={allowAll} />
      <Body>You can change these later in Android settings.</Body>
      <Button label="Continue" kind="secondary" onPress={done} disabled={!granted.mic} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  name: { fontSize: 16, fontFamily: fonts.semibold, color: colors.fg },
  why: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  state: { fontSize: 13, color: colors.muted },
  link: { fontSize: 14, color: colors.saffron, fontFamily: fonts.semibold },
});
