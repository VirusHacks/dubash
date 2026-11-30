import {
  AudioSession,
  isTrackReference,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useConnectionState,
  useTracks,
  VideoTrack,
} from "@livekit/react-native";
import * as Calls from "expo-callkit-telecom";
import { ConnectionState, ParticipantKind, Track } from "livekit-client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { LanguageList } from "../components/LanguageList";
import { colors } from "../components/ui";
import { api } from "../lib/api";
import { languageLabel } from "../lib/languages";
import { useSession } from "../lib/session";
import { endMessage, hangUp, markConnected, remoteEnded, type ActiveCall } from "./callController";
import { useCaptions } from "./useCaptions";
import { useTranslationRouting } from "./useTranslationRouting";

export function InCall({ call }: { call: ActiveCall }) {
  const { profile } = useSession();
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const [lang, setLang] = useState(profile?.lang ?? "en");
  const [captionsOn, setCaptionsOn] = useState(true);
  const [speaker, setSpeaker] = useState(call.video);
  const [picking, setPicking] = useState(false);

  useTranslationRouting(lang);
  const captions = useCaptions(lang);

  // The token already carries our language; only push a change, and only once
  // connected (LiveKit rejects signal requests before that).
  const connection = useConnectionState();
  useEffect(() => {
    if (connection !== ConnectionState.Connected) return;
    if (localParticipant.attributes?.lang === lang) return;
    localParticipant.setAttributes({ lang }).catch(() => {});
  }, [connection, localParticipant, lang]);

  // Peer presence drives "connected" and "they hung up".
  const peerParticipant = useRemoteParticipants().find(
    (p) => p.kind !== ParticipantKind.AGENT && p.identity === call.peer.uid,
  );
  const everJoined = useRef(false);
  useEffect(() => {
    if (peerParticipant) {
      everJoined.current = true;
      markConnected();
    } else if (everJoined.current) {
      remoteEnded("Call ended");
      api.end(call.callId).catch(() => {});
    }
  }, [peerParticipant, call.callId]);

  // While waiting for the callee, poll the server as a backup to room deletion.
  useEffect(() => {
    if (call.role !== "caller" || peerParticipant) return;
    const t = setInterval(async () => {
      const { status } = await api.callStatus(call.callId).catch(() => ({ status: "ringing" as const }));
      if (status !== "ringing" && status !== "accepted") remoteEnded(endMessage(status));
    }, 2000);
    return () => clearInterval(t);
  }, [call.role, call.callId, peerParticipant]);

  // Speakerphone by default for video, earpiece for voice (Android output ids).
  useEffect(() => {
    AudioSession.selectAudioOutput(speaker ? "speaker" : "earpiece").catch(() => {});
  }, [speaker]);

  const tracks = useTracks([Track.Source.Camera]);
  const remoteVideo = tracks.find((t) => isTrackReference(t) && t.participant.identity === call.peer.uid);
  const localVideo = tracks.find((t) => isTrackReference(t) && t.participant.isLocal);

  async function toggleMic() {
    const next = !isMicrophoneEnabled;
    await localParticipant.setMicrophoneEnabled(next);
    if (call.sessionId) Calls.setMuted(call.sessionId, !next).catch(() => {});
  }

  const status = useMemo(() => {
    if (peerParticipant) return languageLabel(call.peer.lang);
    if (call.role === "caller") return "Ringing…";
    return "Connecting…";
  }, [peerParticipant, call.peer.lang, call.role]);

  return (
    <View style={styles.root}>
      {remoteVideo && isTrackReference(remoteVideo) ? (
        <VideoTrack trackRef={remoteVideo} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : (
        <View style={styles.avatarWrap}>
          <Text style={styles.avatar}>{call.peer.name.slice(0, 1).toUpperCase()}</Text>
        </View>
      )}

      <View style={styles.top}>
        <Text style={styles.name}>{call.peer.name}</Text>
        <Text style={styles.status}>{status}</Text>
        <Text style={styles.hint}>
          You hear them in {languageLabel(lang)} · translated by Dubash
        </Text>
      </View>

      {localVideo && isTrackReference(localVideo) && isCameraEnabled && (
        <VideoTrack trackRef={localVideo} style={styles.self} objectFit="cover" mirror />
      )}

      {captionsOn && captions.length > 0 && (
        <View style={styles.captions}>
          {captions.map((c) => (
            <Text key={c.id} style={styles.caption}>{c.text}</Text>
          ))}
        </View>
      )}

      <View style={styles.controls}>
        <Ctrl label={isMicrophoneEnabled ? "Mute" : "Unmute"} icon={isMicrophoneEnabled ? "🎤" : "🔇"} onPress={toggleMic} />
        <Ctrl label="Camera" icon={isCameraEnabled ? "🎥" : "📷"} onPress={() => localParticipant.setCameraEnabled(!isCameraEnabled)} />
        <Ctrl label={speaker ? "Speaker" : "Earpiece"} icon={speaker ? "🔊" : "🔈"} onPress={() => setSpeaker((v) => !v)} />
        <Ctrl label="Captions" icon="CC" onPress={() => setCaptionsOn((v) => !v)} active={captionsOn} />
        <Ctrl label="Language" icon="🌐" onPress={() => setPicking(true)} />
        <Pressable accessibilityLabel="End call" style={styles.end} onPress={() => { hangUp(); room.disconnect(); }}>
          <Text style={styles.endText}>⏹</Text>
        </Pressable>
      </View>

      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Hear them in</Text>
          <LanguageList value={lang} onChange={(c) => { setLang(c); setPicking(false); }} />
        </View>
      </Modal>
    </View>
  );
}

function Ctrl({ label, icon, onPress, active }: { label: string; icon: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} style={[styles.ctrl, active && styles.ctrlActive]}>
      <Text style={styles.ctrlIcon}>{icon}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.callBg },
  avatarWrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  avatar: { fontSize: 96, color: "#fff", opacity: 0.85 },
  top: { position: "absolute", top: 64, left: 24, right: 24, alignItems: "center", gap: 4 },
  name: { color: "#fff", fontSize: 26, fontWeight: "600" },
  status: { color: "#E7E3DC", fontSize: 15 },
  hint: { color: "#A8A39A", fontSize: 12, marginTop: 4 },
  self: { position: "absolute", right: 16, top: 160, width: 110, height: 160, borderRadius: 14, overflow: "hidden" },
  captions: { position: "absolute", left: 16, right: 16, bottom: 140, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 14, padding: 12, gap: 6 },
  caption: { color: "#fff", fontSize: 17, lineHeight: 23 },
  controls: { position: "absolute", left: 0, right: 0, bottom: 40, flexDirection: "row", justifyContent: "space-evenly", alignItems: "center" },
  ctrl: { width: 52, height: 52, borderRadius: 26, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  ctrlActive: { backgroundColor: "rgba(255,255,255,0.3)" },
  ctrlIcon: { color: "#fff", fontSize: 20, fontWeight: "700" },
  end: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" },
  endText: { color: "#fff", fontSize: 22 },
  sheet: { flex: 1, padding: 24, paddingTop: 48, backgroundColor: colors.bg },
  sheetTitle: { fontSize: 22, fontWeight: "600", marginBottom: 12 },
});
