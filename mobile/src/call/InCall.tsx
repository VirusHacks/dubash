/**
 * In-call UI. Voice calls look like WhatsApp (avatar, name, timer, round
 * buttons); once either side turns on video it becomes FaceTime-style
 * (full-bleed remote video, small self view, frosted controls).
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  AudioSession,
  isTrackReference,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
  VideoTrack,
  type TrackReference,
} from "@livekit/react-native";
import * as Calls from "expo-callkit-telecom";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { ConnectionState, ParticipantKind, Track, type LocalVideoTrack } from "livekit-client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LanguageList } from "../components/LanguageList";
import { Avatar, type IconName } from "../components/ui";
import { api } from "../lib/api";
import { languageLabel } from "../lib/languages";
import { useSession } from "../lib/session";
import { colors, radius, space, fonts } from "../theme";
import { endMessage, hangUp, markConnected, remoteEnded, setSummary, type ActiveCall } from "./callController";
import { useCaptions, type Caption } from "./useCaptions";
import { useTranslationRouting } from "./useTranslationRouting";

const SUMMARY_RPC = "dubash.summary"; // backend/translator/src/config.py
const SUMMARY_MIN_MS = 15_000; // don't summarise "hello? wrong number"

function parseSummary(raw: string): Record<string, string> {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function tap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mm.slice(-2)}:${ss}` : `${mm}:${ss}`;
}

function useTimer(since?: number): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  return since ? formatDuration(now - since) : null;
}

export function InCall({ call }: { call: ActiveCall }) {
  const { profile } = useSession();
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const [lang, setLang] = useState(profile?.lang ?? "en");
  const [captionsOn, setCaptionsOn] = useState(true);
  const [speaker, setSpeaker] = useState(call.video);
  const [picking, setPicking] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [wrapping, setWrapping] = useState(false);

  // The agent also broadcasts the summary when the *other* person hangs up.
  useEffect(() => {
    room.registerTextStreamHandler(SUMMARY_RPC, async (reader) => {
      setSummary(parseSummary(await reader.readAll()));
    });
    return () => room.unregisterTextStreamHandler(SUMMARY_RPC);
  }, [room]);

  useTranslationRouting(lang);
  const captions = useCaptions(lang);
  const timer = useTimer(call.connectedAt);

  // The token already carries our language; only push a change, and only once
  // connected (LiveKit rejects signal requests before that).
  const connection = useConnectionState();
  useEffect(() => {
    if (connection !== ConnectionState.Connected) return;
    if (localParticipant.attributes?.lang === lang) return;
    localParticipant.setAttributes({ lang }).catch(() => {});
  }, [connection, localParticipant, lang]);

  // Peer presence drives "connected" and "they hung up".
  const peer = useRemoteParticipants().find(
    (p) => p.kind !== ParticipantKind.AGENT && p.identity === call.peer.uid,
  );
  const everJoined = useRef(false);
  useEffect(() => {
    if (peer) {
      everJoined.current = true;
      markConnected();
    } else if (everJoined.current) {
      remoteEnded("Call ended");
      api.end(call.callId).catch(() => {});
    }
  }, [peer, call.callId]);

  // While waiting for the callee, poll the server as a backup to room deletion.
  useEffect(() => {
    if (call.role !== "caller" || peer) return;
    const t = setInterval(async () => {
      const { status } = await api.callStatus(call.callId).catch(() => ({ status: "ringing" as const }));
      if (status !== "ringing" && status !== "accepted") remoteEnded(endMessage(status));
    }, 2000);
    return () => clearInterval(t);
  }, [call.role, call.callId, peer]);

  // Speakerphone for video, earpiece for voice — like any phone call.
  useEffect(() => {
    AudioSession.selectAudioOutput(speaker ? "speaker" : "earpiece").catch(() => {});
  }, [speaker]);

  const tracks = useTracks([Track.Source.Camera]);
  const remoteVideo = tracks.find(
    (t): t is TrackReference => isTrackReference(t) && t.participant.identity === call.peer.uid && !t.publication.isMuted,
  );
  const localVideo = tracks.find((t): t is TrackReference => isTrackReference(t) && t.participant.isLocal);
  const isVideo = Boolean(remoteVideo || isCameraEnabled);

  const status = useMemo(() => {
    if (peer && timer) return timer;
    if (call.role === "caller") return call.phase === "calling" ? "Ringing…" : "Connecting…";
    return "Connecting…";
  }, [peer, timer, call.role, call.phase]);

  const actions = {
    async mic() {
      tap();
      const next = !isMicrophoneEnabled;
      await localParticipant.setMicrophoneEnabled(next);
      if (call.sessionId) Calls.setMuted(call.sessionId, !next).catch(() => {});
    },
    async camera() {
      tap();
      const next = !isCameraEnabled;
      await localParticipant.setCameraEnabled(next);
      if (next) setSpeaker(true);
    },
    async flip() {
      tap();
      const next = facing === "user" ? "environment" : "user";
      const track = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack as LocalVideoTrack | undefined;
      await track?.restartTrack({ facingMode: next }).catch(() => {});
      setFacing(next);
    },
    speaker() {
      tap();
      setSpeaker((v) => !v);
    },
    captions() {
      tap();
      setCaptionsOn((v) => !v);
    },
    async end() {
      if (wrapping) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      const agent = [...room.remoteParticipants.values()].find((x) => x.kind === ParticipantKind.AGENT);
      const talked = call.connectedAt && Date.now() - call.connectedAt >= SUMMARY_MIN_MS;
      if (agent && talked) {
        // Ask the translator for the bilingual summary before leaving.
        setWrapping(true);
        localParticipant.setMicrophoneEnabled(false).catch(() => {});
        try {
          const raw = await localParticipant.performRpc({
            destinationIdentity: agent.identity,
            method: SUMMARY_RPC,
            payload: "{}",
            responseTimeout: 30_000,
          });
          setSummary(parseSummary(raw));
        } catch {
          // No summary is fine; never block hanging up.
        }
      }
      hangUp();
      room.disconnect();
    },
  };

  const langLine = `Speaks ${languageLabel(call.peer.lang).split(" · ")[0]} · you hear ${languageLabel(lang).split(" · ")[0]}`;

  return (
    <View style={styles.root}>
      {isVideo ? (
        <VideoLayout
          call={call}
          status={status}
          langLine={langLine}
          remoteVideo={remoteVideo}
          localVideo={isCameraEnabled ? localVideo : undefined}
          captions={captionsOn ? captions : []}
          mic={isMicrophoneEnabled}
          camera={isCameraEnabled}
          captionsOn={captionsOn}
          mirror={facing === "user"}
          actions={actions}
          onLanguage={() => setPicking(true)}
        />
      ) : (
        <VoiceLayout
          call={call}
          status={status}
          langLine={langLine}
          captions={captionsOn ? captions : []}
          mic={isMicrophoneEnabled}
          speaker={speaker}
          captionsOn={captionsOn}
          actions={actions}
          onLanguage={() => setPicking(true)}
        />
      )}

      {wrapping && (
        <View style={styles.wrapping}>
          <Ionicons name="document-text-outline" size={40} color="#fff" />
          <Text style={styles.wrappingTitle}>Ending call</Text>
          <Text style={styles.wrappingBody}>Writing a summary of what you agreed, in both languages…</Text>
        </View>
      )}

      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Hear {call.peer.name.split(" ")[0]} in</Text>
          <LanguageList value={lang} onChange={(c) => { setLang(c); setPicking(false); }} />
        </View>
      </Modal>
    </View>
  );
}

// --- shared bits ---------------------------------------------------------------

type Actions = Record<"mic" | "camera" | "flip" | "speaker" | "captions" | "end", () => void>;

function RoundButton({
  icon,
  label,
  onPress,
  active,
  danger,
  size = 64,
}: {
  icon: IconName;
  label?: string;
  onPress: () => void;
  active?: boolean;
  danger?: boolean;
  size?: number;
}) {
  const bg = danger ? colors.danger : active ? "#fff" : colors.glass;
  const fg = active && !danger ? colors.ink : "#fff";
  return (
    <View style={styles.roundWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }]}
      >
        <Ionicons name={icon} size={size * 0.42} color={fg} />
      </Pressable>
      {label && <Text style={styles.roundLabel}>{label}</Text>}
    </View>
  );
}

function Captions({ items }: { items: Caption[] }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.captions}>
      {items.map((c, i) => (
        <Text key={c.id} style={[styles.caption, i < items.length - 1 && { opacity: 0.6 }]}>
          {c.text}
        </Text>
      ))}
    </View>
  );
}

function Badge() {
  return (
    <View style={styles.badge}>
      <Ionicons name="language" size={13} color={colors.onInkMuted} />
      <Text style={styles.badgeText}>Dubbed live by Dubash</Text>
    </View>
  );
}

// --- WhatsApp-style voice call ---------------------------------------------------

function VoiceLayout(p: {
  call: ActiveCall;
  status: string;
  langLine: string;
  captions: Caption[];
  mic: boolean;
  speaker: boolean;
  captionsOn: boolean;
  actions: Actions;
  onLanguage: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={["#0E3B36", colors.ink]} style={[styles.fill, { paddingTop: insets.top + space.lg }]}>
      <Badge />
      <View style={styles.voiceTop}>
        <Avatar name={p.call.peer.name} size={120} />
        <Text style={styles.voiceName}>{p.call.peer.name}</Text>
        <Text style={styles.voiceStatus}>{p.status}</Text>
        <Pressable style={styles.langPill} onPress={p.onLanguage}>
          <Text style={styles.langPillText}>{p.langLine}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.onInkMuted} />
        </Pressable>
      </View>
      <View style={styles.voiceMiddle}>
        <Captions items={p.captions} />
      </View>
      <View style={[styles.voiceBar, { paddingBottom: insets.bottom + space.xl }]}>
        <View style={styles.smallRow}>
          <Pressable style={[styles.smallPill, p.captionsOn && styles.smallPillOn]} onPress={p.actions.captions}>
            <Ionicons name="text" size={14} color={p.captionsOn ? colors.ink : "#fff"} />
            <Text style={[styles.smallPillText, p.captionsOn && { color: colors.ink }]}>Captions</Text>
          </Pressable>
        </View>
        <View style={styles.buttonRow}>
          <RoundButton icon={p.speaker ? "volume-high" : "volume-medium-outline"} label="Speaker" active={p.speaker} onPress={p.actions.speaker} />
          <RoundButton icon="videocam-outline" label="Video" onPress={p.actions.camera} />
          <RoundButton icon={p.mic ? "mic-outline" : "mic-off"} label={p.mic ? "Mute" : "Unmute"} active={!p.mic} onPress={p.actions.mic} />
          <RoundButton icon="call" label="End" danger onPress={p.actions.end} />
        </View>
      </View>
    </LinearGradient>
  );
}

// --- FaceTime-style video call ---------------------------------------------------

function VideoLayout(p: {
  call: ActiveCall;
  status: string;
  langLine: string;
  remoteVideo?: TrackReference;
  localVideo?: TrackReference;
  captions: Caption[];
  mic: boolean;
  camera: boolean;
  captionsOn: boolean;
  mirror: boolean;
  actions: Actions;
  onLanguage: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [pipRight, setPipRight] = useState(true);
  return (
    <View style={styles.fill}>
      {p.remoteVideo ? (
        <VideoTrack trackRef={p.remoteVideo} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : (
        <LinearGradient colors={["#1F2937", colors.ink]} style={[StyleSheet.absoluteFill, styles.center]}>
          <Avatar name={p.call.peer.name} size={140} />
        </LinearGradient>
      )}

      <LinearGradient colors={["rgba(0,0,0,0.65)", "transparent"]} style={[styles.videoTop, { paddingTop: insets.top + space.md }]}>
        <Text style={styles.videoName}>{p.call.peer.name}</Text>
        <Text style={styles.videoStatus}>{p.status}</Text>
        <Pressable style={styles.langPill} onPress={p.onLanguage}>
          <Text style={styles.langPillText}>{p.langLine}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.onInkMuted} />
        </Pressable>
      </LinearGradient>

      {p.localVideo && (
        <Pressable
          accessibilityLabel="Move your preview"
          onPress={() => setPipRight((v) => !v)}
          style={[styles.pip, { top: insets.top + 120 }, pipRight ? { right: space.lg } : { left: space.lg }]}
        >
          <VideoTrack trackRef={p.localVideo} style={StyleSheet.absoluteFill} objectFit="cover" mirror={p.mirror} />
        </Pressable>
      )}

      <View style={[styles.videoBottom, { paddingBottom: insets.bottom + space.lg }]}>
        <Captions items={p.captions} />
        <View style={styles.frosted}>
          <RoundButton size={52} icon={p.mic ? "mic" : "mic-off"} active={!p.mic} onPress={p.actions.mic} label={undefined} />
          <RoundButton size={52} icon={p.camera ? "videocam" : "videocam-off"} active={!p.camera} onPress={p.actions.camera} />
          <RoundButton size={52} icon="camera-reverse-outline" onPress={p.actions.flip} />
          <RoundButton size={52} icon="text" active={p.captionsOn} onPress={p.actions.captions} />
          <RoundButton size={52} icon="call" danger onPress={p.actions.end} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  fill: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center" },
  badgeText: { color: colors.onInkMuted, fontSize: 12, fontFamily: fonts.semibold },
  voiceTop: { alignItems: "center", gap: space.sm, marginTop: space.xxl },
  voiceName: { color: colors.onInk, fontSize: 30, fontFamily: fonts.bold, marginTop: space.md },
  voiceStatus: { color: colors.onInkMuted, fontSize: 16, fontVariant: ["tabular-nums"] },
  langPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.glass, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 12, marginTop: space.sm },
  langPillText: { color: colors.onInk, fontSize: 13, fontFamily: fonts.semibold },
  voiceMiddle: { flex: 1, justifyContent: "flex-end", paddingHorizontal: space.xl, paddingBottom: space.lg },
  voiceBar: { backgroundColor: "rgba(0,0,0,0.35)", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space.lg, gap: space.lg },
  smallRow: { flexDirection: "row", justifyContent: "center" },
  smallPill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: colors.glass },
  smallPillOn: { backgroundColor: "#fff" },
  smallPillText: { color: "#fff", fontSize: 13, fontFamily: fonts.semibold },
  buttonRow: { flexDirection: "row", justifyContent: "space-evenly" },
  roundWrap: { alignItems: "center", gap: 6 },
  roundLabel: { color: colors.onInkMuted, fontSize: 12 },
  captions: { backgroundColor: "rgba(0,0,0,0.45)", borderRadius: radius.lg, padding: space.md, gap: 6, marginHorizontal: space.lg },
  caption: { color: "#fff", fontSize: 18, lineHeight: 25, fontFamily: fonts.medium },
  videoTop: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", paddingBottom: space.xxl, gap: 4 },
  videoName: { color: "#fff", fontSize: 22, fontFamily: fonts.bold },
  videoStatus: { color: colors.onInkMuted, fontSize: 14, fontVariant: ["tabular-nums"] },
  pip: { position: "absolute", width: 108, height: 160, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.3)" },
  videoBottom: { position: "absolute", left: 0, right: 0, bottom: 0, gap: space.md },
  frosted: { flexDirection: "row", justifyContent: "space-evenly", alignItems: "center", marginHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.xl, backgroundColor: "rgba(30,30,30,0.72)" },
  sheet: { flex: 1, padding: space.xl, paddingTop: 48, backgroundColor: colors.bg },
  wrapping: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(20,18,15,0.92)", alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xxl },
  wrappingTitle: { color: "#fff", fontSize: 22, fontFamily: fonts.bold },
  wrappingBody: { color: colors.onInkMuted, fontSize: 15, textAlign: "center", lineHeight: 22 },
  sheetTitle: { fontSize: 22, fontFamily: fonts.bold, marginBottom: space.md, color: colors.fg },
});
