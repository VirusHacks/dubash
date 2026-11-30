import { AudioSession, LiveKitRoom } from "@livekit/react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { clearCall, roomDisconnected, remoteEnded, useActiveCall, type ActiveCall } from "../../call/callController";
import { formatDuration, InCall } from "../../call/InCall";
import { Icon, type IconName } from "../../components/Icon";
import { Avatar, Button, Loading } from "../../components/ui";
import { getLanguage, languageLabel } from "../../lib/languages";
import { useSession } from "../../lib/session";
import { colors, fonts, gutter, radius, scriptLineHeight, space } from "../../theme";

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
  if (!audioReady) return <Loading dark label="Starting call" />;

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

const REASON_ICON: Record<string, IconName> = {
  "Call declined": "phoneMissed",
  "No answer": "phoneMissed",
  "Connection lost": "offline",
};

function Ended({ call }: { call: ActiveCall | null }) {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const duration = call?.connectedAt && call.endedAt ? formatDuration(call.endedAt - call.connectedAt) : null;
  const myLang = profile?.lang ?? "";
  const summary = call?.summary?.[myLang] ?? (call?.summary ? Object.values(call.summary)[0] : undefined);
  const reason = call?.endedReason ?? "Call ended";
  const unanswered = !call?.connectedAt;

  function share() {
    if (!call || !summary) return;
    const both = Object.entries(call.summary ?? {})
      .map(([lang, text]) => `${languageLabel(lang)}\n${text}`)
      .join("\n\n");
    Share.share({ message: `Dubash call with ${call.peer.name}${duration ? ` (${duration})` : ""}\n\n${both}` });
  }

  const otherSummaries = Object.keys(call?.summary ?? {}).filter((l) => l !== myLang).map((l) => getLanguage(l)?.name ?? l);

  return (
    <LinearGradient colors={[colors.forest, colors.pine]} style={styles.root}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space[10], paddingBottom: insets.bottom + space[6] }]}>
        <View style={styles.head}>
          {call && <Avatar name={call.peer.name} size={96} dark />}
          {call && <Text style={styles.name} accessibilityRole="header">{call.peer.name}</Text>}
          <View style={[styles.reason, unanswered && { backgroundColor: colors.dangerSoft }]} accessibilityLiveRegion="polite">
            <Icon name={REASON_ICON[reason] ?? "phoneEnd"} size={14} color={unanswered ? colors.danger : colors.onDarkMuted} />
            <Text style={[styles.reasonText, unanswered && { color: colors.danger }]}>{reason}</Text>
            {duration && <Text style={styles.duration}>· {duration}</Text>}
          </View>
          {unanswered && <Text style={styles.closing}>Closing in a moment…</Text>}
        </View>

        {summary && (
          <View style={styles.summary}>
            <View style={styles.summaryHead}>
              <View style={styles.summaryIcon}>
                <Icon name="summary" size={16} color={colors.forest} />
              </View>
              <Text style={styles.summaryLabel}>What you agreed</Text>
            </View>
            <Text style={styles.summaryText}>{summary}</Text>
            {otherSummaries.length > 0 && (
              <Text style={styles.summaryAlso}>
                {call?.peer.name.split(" ")[0]} got the same summary in {otherSummaries.join(", ")}.
              </Text>
            )}
            <View style={styles.note}>
              <Icon name="alert" size={14} color={colors.onDarkFaint} />
              <Text style={styles.noteText}>Machine-made summary. Double-check amounts and dates.</Text>
            </View>
          </View>
        )}

        <View style={styles.actions}>
          {summary && <Button label="Share summary" icon="share" kind="onDark" onPress={share} />}
          <Button label="Done" kind={summary ? "glass" : "onDark"} onPress={leave} />
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.pine },
  content: { flexGrow: 1, paddingHorizontal: gutter, gap: space[6], justifyContent: "center" },
  head: { alignItems: "center", gap: space[3] },
  name: { color: colors.onDark, fontSize: 28, lineHeight: 34, letterSpacing: -0.7, fontFamily: fonts.bold, marginTop: space[2], textAlign: "center" },
  reason: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: colors.glassLight },
  reasonText: { color: colors.onDarkMuted, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  duration: { color: colors.onDarkMuted, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, fontVariant: ["tabular-nums"] },
  closing: { color: colors.onDarkFaint, fontFamily: fonts.medium, fontSize: 13 },
  summary: { backgroundColor: colors.glass, borderRadius: radius.xl, padding: space[5], gap: space[3], borderWidth: 1, borderColor: colors.glassBorder },
  summaryHead: { flexDirection: "row", alignItems: "center", gap: space[2] },
  summaryIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.live, alignItems: "center", justifyContent: "center" },
  summaryLabel: { color: colors.live, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, letterSpacing: 1, textTransform: "uppercase" },
  summaryText: { color: colors.onDark, fontFamily: fonts.medium, fontSize: 17, lineHeight: scriptLineHeight(17) },
  summaryAlso: { color: colors.onDarkMuted, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  note: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: space[3], borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  noteText: { color: colors.onDarkFaint, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, flex: 1 },
  actions: { gap: space[3] },
});
