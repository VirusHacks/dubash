import { AudioSession, LiveKitRoom } from "@livekit/react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { clearCall, roomDisconnected, remoteEnded, useActiveCall, type ActiveCall } from "../../call/callController";
import { formatDuration, InCall } from "../../call/InCall";
import { Avatar, Button } from "../../components/ui";
import { colors, space } from "../../theme";

function leave() {
  clearCall();
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const call = useActiveCall();
  const [audioReady, setAudioReady] = useState(Platform.OS !== "android");

  // Android: put the audio stack in call mode (echo cancellation, earpiece/speaker).
  // iOS audio is owned by CallKit via expo-callkit-telecom, so we don't touch it there.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    AudioSession.startAudioSession().finally(() => setAudioReady(true));
    return () => {
      AudioSession.stopAudioSession();
    };
  }, []);

  const ended = !call || call.callId !== id || call.phase === "ended";

  // Short calls that never connected close by themselves, like a normal dialer.
  useEffect(() => {
    if (!ended || call?.connectedAt) return;
    const t = setTimeout(leave, 2000);
    return () => clearTimeout(t);
  }, [ended, call?.connectedAt]);

  if (ended) return <Ended call={call} />;
  if (!audioReady) return <View style={styles.root} />;

  return (
    <LiveKitRoom
      serverUrl={call.url}
      token={call.token}
      connect
      audio
      video={call.video}
      onDisconnected={() => roomDisconnected()}
      onError={() => remoteEnded("Connection lost")}
    >
      <InCall call={call} />
    </LiveKitRoom>
  );
}

function Ended({ call }: { call: ActiveCall | null }) {
  const duration = call?.connectedAt && call.endedAt ? formatDuration(call.endedAt - call.connectedAt) : null;
  return (
    <LinearGradient colors={["#0E3B36", colors.ink]} style={[styles.root, styles.center]}>
      {call && <Avatar name={call.peer.name} size={96} />}
      {call && <Text style={styles.name}>{call.peer.name}</Text>}
      <Text style={styles.reason}>{call?.endedReason ?? "Call ended"}</Text>
      {duration && <Text style={styles.duration}>{duration}</Text>}
      <View style={styles.actions}>
        <Button label="Done" kind="light" onPress={leave} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  center: { alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  name: { color: colors.onInk, fontSize: 26, fontWeight: "700", marginTop: space.md },
  reason: { color: colors.onInkMuted, fontSize: 17 },
  duration: { color: colors.onInkMuted, fontSize: 15, fontVariant: ["tabular-nums"] },
  actions: { alignSelf: "stretch", marginTop: space.xxl },
});
