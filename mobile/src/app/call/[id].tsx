import { AudioSession, LiveKitRoom } from "@livekit/react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { clearCall, roomDisconnected, remoteEnded, useActiveCall, type ActiveCall } from "../../call/callController";
import { formatDuration, InCall } from "../../call/InCall";
import { Avatar, Button } from "../../components/ui";
import { languageLabel } from "../../lib/languages";
import { useSession } from "../../lib/session";
import { colors, space, fonts } from "../../theme";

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
  const { profile } = useSession();
  const duration = call?.connectedAt && call.endedAt ? formatDuration(call.endedAt - call.connectedAt) : null;
  const myLang = profile?.lang ?? "";
  const summary = call?.summary?.[myLang] ?? (call?.summary ? Object.values(call.summary)[0] : undefined);

  function share() {
    if (!call || !summary) return;
    const both = Object.entries(call.summary ?? {})
      .map(([lang, text]) => `${languageLabel(lang)}\n${text}`)
      .join("\n\n");
    Share.share({ message: `Dubash call with ${call.peer.name}${duration ? ` (${duration})` : ""}\n\n${both}` });
  }

  return (
    <LinearGradient colors={["#0E3B36", colors.ink]} style={styles.root}>
      <ScrollView contentContainerStyle={styles.center}>
        {call && <Avatar name={call.peer.name} size={88} />}
        {call && <Text style={styles.name}>{call.peer.name}</Text>}
        <Text style={styles.reason}>{call?.endedReason ?? "Call ended"}</Text>
        {duration && <Text style={styles.duration}>{duration}</Text>}
        {summary && (
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>WHAT YOU AGREED</Text>
            <Text style={styles.summaryText}>{summary}</Text>
            <Text style={styles.summaryNote}>Machine-made summary. Double-check amounts and dates.</Text>
          </View>
        )}
        <View style={styles.actions}>
          {summary && <Button label="Share summary" icon="logo-whatsapp" onPress={share} />}
          <Button label="Done" kind="light" onPress={leave} />
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl, paddingTop: 80 },
  name: { color: colors.onInk, fontSize: 26, fontFamily: fonts.bold, marginTop: space.md },
  reason: { color: colors.onInkMuted, fontSize: 17 },
  duration: { color: colors.onInkMuted, fontSize: 15, fontVariant: ["tabular-nums"] },
  actions: { alignSelf: "stretch", marginTop: space.xl, gap: space.md },
  summary: { alignSelf: "stretch", backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 20, padding: space.lg, gap: space.sm, marginTop: space.lg },
  summaryLabel: { color: colors.saffron, fontSize: 11, fontFamily: fonts.heavy, letterSpacing: 1.4 },
  summaryText: { color: "#fff", fontSize: 16, lineHeight: 24 },
  summaryNote: { color: colors.onInkMuted, fontSize: 12 },
});
