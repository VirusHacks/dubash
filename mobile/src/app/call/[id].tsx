import { AudioSession, LiveKitRoom } from "@livekit/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { clearCall, remoteEnded, roomDisconnected, useActiveCall } from "../../call/callController";
import { InCall } from "../../call/InCall";
import { Button, colors } from "../../components/ui";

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

  useEffect(() => {
    if (!ended) return;
    const t = setTimeout(() => {
      clearCall();
      if (router.canGoBack()) router.back();
      else router.replace("/");
    }, 1500);
    return () => clearTimeout(t);
  }, [ended]);

  if (ended) {
    return (
      <View style={styles.center}>
        <Text style={styles.big}>{call?.endedReason ?? "Call ended"}</Text>
        <Button label="Back" kind="secondary" onPress={() => router.replace("/")} />
      </View>
    );
  }
  if (!audioReady) return <View style={styles.center} />;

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

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.callBg, alignItems: "center", justifyContent: "center", gap: 24, padding: 24 },
  big: { color: "#fff", fontSize: 22 },
});
