/**
 * Face-to-face: one phone on the table between two people. The top half is
 * rotated for the person across; each side taps its half before speaking.
 * The phone tells the translator who's talking via its attributes:
 *   lang = the speaking side's language, dubash.f2f_lang = the other side's.
 */
import { AudioSession, LiveKitRoom, useConnectionState, useLocalParticipant, useRoomContext } from "@livekit/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ConnectionState } from "livekit-client";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getF2FSession, setF2FSession, type F2FSession } from "../call/f2fSession";
import { useCaptionsByLang, type Caption } from "../call/useCaptions";
import { Icon } from "../components/Icon";
import { IconButton, LiveDot, Loading } from "../components/ui";
import { getLanguage } from "../lib/languages";
import { colors, fonts, radius, scriptLineHeight, space } from "../theme";

const F2F_ATTR = "dubash.f2f_lang"; // backend/translator/src/config.py

export default function FaceToFace() {
  const [session] = useState(getF2FSession);
  const [audioReady, setAudioReady] = useState(Platform.OS !== "android");

  useEffect(() => {
    if (Platform.OS !== "android") return;
    AudioSession.startAudioSession()
      .then(() => AudioSession.selectAudioOutput("speaker"))
      .catch(() => {})
      .finally(() => setAudioReady(true));
    return () => {
      AudioSession.stopAudioSession();
    };
  }, []);

  useEffect(() => {
    if (!session) router.replace("/interpreter");
  }, [session]);

  if (!session || !audioReady) return <Loading dark label="Starting interpreter" />;

  return (
    <LiveKitRoom serverUrl={session.url} token={session.token} connect audio video={false}>
      <StatusBar style="light" />
      <Conversation s={session} />
    </LiveKitRoom>
  );
}

function Conversation({ s }: { s: F2FSession }) {
  const insets = useSafeAreaInsets();
  const room = useRoomContext();
  const connection = useConnectionState();
  const { localParticipant } = useLocalParticipant();
  const [speaking, setSpeaking] = useState<"me" | "them">("me");
  const captions = useCaptionsByLang([s.myLang, s.otherLang]);

  // Tell the translator which side is talking.
  useEffect(() => {
    if (connection !== ConnectionState.Connected) return;
    const [lang, other] = speaking === "me" ? [s.myLang, s.otherLang] : [s.otherLang, s.myLang];
    if (localParticipant.attributes?.lang === lang) return;
    localParticipant.setAttributes({ lang, [F2F_ATTR]: other }).catch(() => {});
  }, [connection, speaking, localParticipant, s.myLang, s.otherLang]);

  function pick(side: "me" | "them") {
    Haptics.selectionAsync().catch(() => {});
    setSpeaking(side);
  }

  function end() {
    room.disconnect();
    setF2FSession(null);
    if (router.canGoBack()) router.back();
    else router.replace("/interpreter");
  }

  const ready = connection === ConnectionState.Connected;

  return (
    <View style={styles.root}>
      {/* Their half, upside down so they can read it across the table. */}
      <Half
        style={[styles.flipped, { paddingBottom: insets.top + space[5] }]}
        lang={s.otherLang}
        active={speaking === "them"}
        captions={captions[s.otherLang] ?? []}
        onPress={() => pick("them")}
        ready={ready}
      />
      <View style={styles.divider}>
        <IconButton icon="close" label="End conversation" kind="danger" size={52} iconSize={22} onPress={end} />
      </View>
      <Half
        style={{ paddingBottom: insets.bottom + space[5] }}
        lang={s.myLang}
        active={speaking === "me"}
        captions={captions[s.myLang] ?? []}
        onPress={() => pick("me")}
        ready={ready}
      />
    </View>
  );
}

function Half({
  lang,
  active,
  captions,
  onPress,
  ready,
  style,
}: {
  lang: string;
  active: boolean;
  captions: Caption[];
  onPress: () => void;
  ready: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const l = getLanguage(lang);
  const latest = captions.at(-1);
  const hint = !ready ? "Connecting…" : active ? "Listening, speak now" : "Tap here, then speak";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${l?.name ?? lang} side. ${hint}`}
      style={[styles.half, active && styles.halfActive, style]}
    >
      <View style={styles.captionArea}>
        {latest ? (
          <>
            {captions.slice(0, -1).map((c) => (
              <Text key={c.id} style={styles.oldCaption}>{c.text}</Text>
            ))}
            <Text style={styles.caption}>{latest.text}</Text>
          </>
        ) : (
          <Text style={styles.hint}>Translations for you appear here</Text>
        )}
      </View>
      <View style={styles.micRow}>
        <View style={[styles.mic, active ? { backgroundColor: colors.live } : { backgroundColor: colors.glassLight }]}>
          <Icon name={active ? "mic" : "hand"} size={26} color={active ? colors.forest : colors.onDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.langName} numberOfLines={1}>{l?.nativeName ?? lang}</Text>
          <View style={styles.status}>
            {active && ready && <LiveDot />}
            <Text style={[styles.micHint, active && ready && { color: colors.live }]}>{hint}</Text>
          </View>
        </View>
        {l && l.nativeName !== l.name && <Text style={styles.langCode}>{l.name}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.pine },
  half: { flex: 1, paddingHorizontal: space[6], paddingTop: space[6], justifyContent: "space-between", backgroundColor: colors.pine },
  halfActive: { backgroundColor: colors.forest },
  flipped: { transform: [{ rotate: "180deg" }] },
  captionArea: { flex: 1, justifyContent: "flex-end", gap: space[2], paddingBottom: space[5] },
  caption: { color: colors.onDark, fontSize: 26, lineHeight: scriptLineHeight(26), fontFamily: fonts.semibold, letterSpacing: -0.3 },
  oldCaption: { color: colors.onDarkFaint, fontSize: 17, lineHeight: scriptLineHeight(17), fontFamily: fonts.medium },
  hint: { color: colors.onDarkFaint, fontSize: 15, fontFamily: fonts.medium },
  micRow: { flexDirection: "row", alignItems: "center", gap: space[4] },
  mic: { width: 60, height: 60, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  langName: { color: colors.onDark, fontSize: 22, lineHeight: scriptLineHeight(22), fontFamily: fonts.bold },
  status: { flexDirection: "row", alignItems: "center", gap: space[2] },
  micHint: { color: colors.onDarkMuted, fontSize: 13, fontFamily: fonts.medium },
  langCode: { color: colors.onDarkFaint, fontSize: 13, fontFamily: fonts.semibold },
  divider: { height: 1, backgroundColor: colors.pineLine, alignItems: "center", justifyContent: "center", zIndex: 2 },
});
