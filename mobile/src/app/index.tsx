import { Redirect } from "expo-router";
import { ActivityIndicator } from "react-native";
import { getActiveCall } from "../call/callController";
import { Body, Button, Screen, Title } from "../components/ui";
import { useSession } from "../lib/session";

/** Startup gate: decides which screen comes next. */
export default function Index() {
  const s = useSession();
  const call = getActiveCall();
  if (call && call.phase !== "ended") return <Redirect href={`/call/${call.callId}`} />;

  if (!s.firebaseOk) {
    return (
      <Screen>
        <Title>Firebase not configured</Title>
        <Body>
          This build has no google-services.json, so sign-in and ringing are off. Add it to mobile/
          and rebuild (see mobile/README.md).
        </Body>
      </Screen>
    );
  }
  if (!s.ready) return <Screen><ActivityIndicator /></Screen>;
  if (!s.user) return <Redirect href="/sign-in" />;
  if (s.profileError) {
    return (
      <Screen>
        <Title>{"Can't reach Dubash"}</Title>
        <Body>{s.profileError}</Body>
        <Button label="Try again" onPress={s.refreshProfile} />
      </Screen>
    );
  }
  if (s.profile === undefined) return <Screen><ActivityIndicator /></Screen>;
  if (s.profile === null) return <Redirect href="/profile" />;
  if (!s.permissionsDone) return <Redirect href="/permissions" />;
  return <Redirect href="/contacts" />;
}
