import { Redirect } from "expo-router";
import { StyleSheet, View } from "react-native";
import { getActiveCall } from "../call/callController";
import { Icon, type IconName } from "../components/Icon";
import { Button, Loading, Screen, T, Wordmark } from "../components/ui";
import { useSession } from "../lib/session";
import { colors, radius, space } from "../theme";

/** Startup gate: decides which screen comes next. */
export default function Index() {
  const s = useSession();
  const call = getActiveCall();
  if (call && call.phase !== "ended") return <Redirect href={`/call/${call.callId}`} />;

  if (!s.firebaseOk) {
    return (
      <Blocked
        icon="lock"
        title="Firebase not configured"
        body="This build has no google-services.json, so sign-in and ringing are off. Add it to mobile/ and rebuild (see mobile/README.md)."
      />
    );
  }
  if (!s.ready) return <Loading />;
  if (!s.user) return <Redirect href="/sign-in" />;
  if (s.profileError) {
    return (
      <Blocked
        icon="offline"
        title={"Can't reach Dubash"}
        body={s.profileError}
        action={<Button label="Try again" icon="retry" onPress={s.refreshProfile} />}
      />
    );
  }
  if (s.profile === undefined) return <Loading label="Loading your profile" />;
  if (s.profile === null) return <Redirect href="/profile" />;
  if (!s.permissionsDone) return <Redirect href="/permissions" />;
  return <Redirect href="/home" />;
}

function Blocked({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: React.ReactNode }) {
  return (
    <Screen style={styles.screen}>
      <Wordmark />
      <View style={styles.center}>
        <View style={styles.badge}>
          <Icon name={icon} size={28} color={colors.danger} />
        </View>
        <T v="title2" accessibilityRole="header" style={styles.text}>{title}</T>
        <T v="body" style={styles.text}>{body}</T>
      </View>
      {action}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: "space-between" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: space[3], paddingHorizontal: space[2] },
  badge: { width: 72, height: 72, borderRadius: radius.xl, backgroundColor: colors.dangerSoft, alignItems: "center", justifyContent: "center", marginBottom: space[2] },
  text: { textAlign: "center", maxWidth: 340 },
});
