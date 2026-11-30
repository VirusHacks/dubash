import { getPermissionsAsync, requestPermissionsAsync } from "expo-contacts";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, PermissionsAndroid, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../components/Icon";
import { Button, Group, Row, ScreenHeader, T } from "../components/ui";
import { useSession } from "../lib/session";
import { colors, gutter, radius, space } from "../theme";

type Key = "contacts" | "mic" | "camera" | "notifications";

const ITEMS: { key: Key; title: string; why: string; icon: IconName; required?: boolean }[] = [
  { key: "mic", title: "Microphone", why: "So the other person hears you, in their language.", icon: "mic", required: true },
  { key: "contacts", title: "Contacts", why: "To show which of your contacts are on Dubash. Numbers are hashed on your phone, never stored.", icon: "contacts" },
  { key: "camera", title: "Camera", why: "For video calls. You can keep it off.", icon: "camera" },
  { key: "notifications", title: "Notifications", why: "So your phone rings when someone calls, even when Dubash is closed.", icon: "bell" },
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
  const insets = useSafeAreaInsets();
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

  const allGranted = ITEMS.every((i) => granted[i.key]);

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space[4] }]}>
        <ScreenHeader
          eyebrow="Step 2 of 2"
          title="Before your first call"
          subtitle="Dubash asks only for what a call needs. The microphone is required; the rest are up to you."
        />
        <Group>
          {ITEMS.map((i) => (
            <Row
              key={i.key}
              icon={i.icon}
              tone={granted[i.key] ? "accent" : "neutral"}
              title={i.required ? `${i.title} · required` : i.title}
              subtitle={i.why}
              subtitleLines={4}
              right={<Status on={granted[i.key]} />}
            />
          ))}
          <Row
            icon="phoneIncoming"
            tone="neutral"
            title="Full-screen calls"
            subtitle="Android 14+: lets a call ring on the lock screen. Turn on “Full screen notifications” for Dubash."
            subtitleLines={4}
            right={<Button label="Settings" kind="secondary" small onPress={() => Linking.openSettings()} />}
            last
          />
        </Group>
        <T v="caption" style={{ textAlign: "center" }}>You can change these later in Android settings.</T>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space[4] }]}>
        {!allGranted && <Button label="Allow" icon="checkCircle" onPress={allowAll} />}
        <Button label="Continue" icon="arrowRight" kind={allGranted ? "primary" : "outline"} onPress={done} disabled={!granted.mic} />
      </View>
    </View>
  );
}

function Status({ on }: { on: boolean }) {
  return (
    <View style={[styles.status, { backgroundColor: on ? colors.accentSoft : colors.surfaceMuted }]} accessibilityLabel={on ? "Allowed" : "Not yet allowed"}>
      {on && <Icon name="check" size={12} color={colors.accent} strokeWidth={2.5} />}
      <T v="caption" style={{ color: on ? colors.accent : colors.muted }}>{on ? "Allowed" : "Not yet"}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: gutter, gap: space[5], paddingBottom: space[6] },
  footer: { paddingHorizontal: gutter, paddingTop: space[3], gap: space[2], borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.bg },
  status: { flexDirection: "row", alignItems: "center", gap: 3, paddingVertical: 3, paddingHorizontal: space[2], borderRadius: radius.pill },
});
