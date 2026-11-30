/**
 * Face-to-face: one phone on the table between two people. The top half is
 * rotated for the person across; each side taps its half before speaking.
 * The phone tells the translator who's talking via its attributes:
 *   lang = the speaking side's language, dubash.f2f_lang = the other side's.
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { AudioSession, LiveKitRoom, useConnectionState, useLocalParticipant, useRoomContext } from "@livekit/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ConnectionState } from "livekit-client";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getF2FSession, setF2FSession, type F2FSession } from "../call/f2fSession";
import { useCaptionsByLang, type Caption } from "../call/useCaptions";
import { languageLabel } from "../lib/languages";
import { colors, radius, space, fonts } from "../theme";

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

  if (!session || !audioReady) return <View style={styles.root} />;

  return (
    <LiveKitRoom serverUrl={session.url} token={session.token} connect audio video={false}>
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
        style={[styles.flipped, { paddingBottom: insets.top + space.lg }]}
        lang={s.otherLang}
        active={speaking === "them"}
        captions={captions[s.otherLang] ?? []}
        accent={colors.teal}
        onPress={() => pick("them")}
        ready={ready}
      />
      <View style={styles.divider}>
        <Pressable accessibilityLabel="End conversation" onPress={end} style={styles.endBtn}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
      </View>
      <Half
        style={{ paddingBottom: insets.bottom + space.lg }}
        lang={s.myLang}
        active={speaking === "me"}
        captions={captions[s.myLang] ?? []}
        accent={colors.saffron}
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
  accent,
  onPress,
  ready,
  style,
}: {
  lang: string;
  active: boolean;
  captions: Caption[];
  accent: string;
  onPress: () => void;
  ready: boolean;
  style?: object;
}) {
  const name = languageLabel(lang);
  const latest = captions.at(-1);
  return (
    <Pressable onPress={onPress} style={[styles.half, active && { backgroundColor: "#1F1B16" }, style]}>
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
        <View style={[styles.mic, { backgroundColor: active ? accent : "rgba(255,255,255,0.12)" }]}>
          <Ionicons name={active ? "mic" : "mic-outline"} size={30} color="#fff" />
        </View>
        <View>
          <Text style={styles.langName}>{name}</Text>
          <Text style={styles.micHint}>
            {!ready ? "Connecting…" : active ? "Listening, speak now" : "Tap here, then speak"}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  half: { flex: 1, padding: space.xl, justifyContent: "space-between", backgroundColor: colors.ink },
  flipped: { transform: [{ rotate: "180deg" }] },
  captionArea: { flex: 1, justifyContent: "flex-end", gap: space.sm, paddingBottom: space.lg },
  caption: { color: "#fff", fontSize: 26, lineHeight: 34, fontFamily: fonts.semibold },
  oldCaption: { color: colors.onInkMuted, fontSize: 17, lineHeight: 23 },
  hint: { color: "rgba(255,255,255,0.35)", fontSize: 15 },
  micRow: { flexDirection: "row", alignItems: "center", gap: space.lg },
  mic: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  langName: { color: "#fff", fontSize: 20, fontFamily: fonts.bold },
  micHint: { color: colors.onInkMuted, fontSize: 13, marginTop: 2 },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", zIndex: 2 },
  endBtn: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" },
});
