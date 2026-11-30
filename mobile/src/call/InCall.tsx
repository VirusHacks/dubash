/**
 * In-call UI. Voice calls are an ambient forest stage (avatar that glows while
 * the other person talks, timer, captions, floating controls); once either side
 * turns on video it becomes FaceTime-style (edge-to-edge remote video, draggable
 * self view, glass controls). All call logic (summary RPC, presence, polling,
 * audio routing, language attribute) is unchanged from the previous design.
 */
import {
  AudioSession,
  isTrackReference,
  useConnectionState,
  useIsSpeaking,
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
import { StatusBar } from "expo-status-bar";
import { ConnectionState, ParticipantKind, Track, type LocalVideoTrack, type Participant } from "livekit-client";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { ActivityIndicator, Animated, Easing, PanResponder, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../components/Icon";
import { LanguageList } from "../components/LanguageList";
import { Avatar, LiveDot, PressableScale, Sheet } from "../components/ui";
import { api } from "../lib/api";
import { getLanguage } from "../lib/languages";
import { useSession } from "../lib/session";
import { colors, fonts, gutter, radius, scriptLineHeight, size, space } from "../theme";
import { endMessage, hangUp, markConnected, remoteEnded, setSummary, type ActiveCall } from "./callController";
import { useCaptions, type Caption } from "./useCaptions";
import { ChatSheet } from "../chat/ChatSheet";
import { holdCallMic } from "../chat/voice/callMic";
import { clearVoiceFiles } from "../chat/voice/player";
import { useChat } from "../chat/shared/useChat";
import type { RoomLike, RoomParticipantLike } from "../chat/shared/client";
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

const shortName = (code: string | undefined) => getLanguage(code)?.name ?? code ?? "";

/** Stable (module-level) so useChat doesn't rebuild its client every render. */
function isAgent(p: RoomParticipantLike): boolean {
  return (p as { kind?: unknown }).kind === ParticipantKind.AGENT;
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
  const [chatOpen, setChatOpen] = useState(false);

  // The agent also broadcasts the summary when the *other* person hangs up.
  useEffect(() => {
    room.registerTextStreamHandler(SUMMARY_RPC, async (reader) => {
      setSummary(parseSummary(await reader.readAll()));
    });
    return () => room.unregisterTextStreamHandler(SUMMARY_RPC);
  }, [room]);

  // In-call chat lives here, at call level: opening or closing the chat view
  // never resets it, and it never touches tracks or the audio session.
  const { chat, state: chatState } = useChat(room as unknown as RoomLike, { isAgent });
  // Voice notes pause the call mic while they record or play (see chat/voice/callMic).
  const holdMic = useCallback(() => holdCallMic(localParticipant), [localParticipant]);
  // Downloaded voice notes live in the cache for the call only.
  useEffect(() => clearVoiceFiles, []);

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
  const remotes = useRemoteParticipants();
  const peer = remotes.find((p) => p.kind !== ParticipantKind.AGENT && p.identity === call.peer.uid);
  const translatorOn = remotes.some((p) => p.kind === ParticipantKind.AGENT);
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

  const ringing = !peer;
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
    language() {
      tap();
      setPicking(true);
    },
    chat() {
      tap();
      setChatOpen(true);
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

  const shared: Shared = {
    call,
    peer,
    status,
    ringing,
    reconnecting: connection === ConnectionState.Reconnecting,
    translatorOn,
    peerLang: shortName(call.peer.lang),
    myLang: shortName(lang),
    captions: captionsOn ? captions : [],
    captionsOn,
    mic: isMicrophoneEnabled,
    unread: chatState.unread,
    actions,
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {isVideo ? (
        <VideoLayout
          {...shared}
          remoteVideo={remoteVideo}
          localVideo={isCameraEnabled ? localVideo : undefined}
          camera={isCameraEnabled}
          mirror={facing === "user"}
        />
      ) : (
        <VoiceLayout {...shared} speaker={speaker} />
      )}

      <ChatSheet
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        chat={chat}
        state={chatState}
        myLang={lang}
        peerName={call.peer.name}
        peerLang={(peer?.attributes?.lang as string | undefined) ?? call.peer.lang}
        status={status}
        offline={connection === ConnectionState.Reconnecting}
        remoteVideo={remoteVideo}
        holdMic={holdMic}
      />

      {wrapping && <Wrapping />}

      <Sheet
        visible={picking}
        onClose={() => setPicking(false)}
        title={`Hear ${call.peer.name.split(" ")[0]} in`}
        subtitle={`${call.peer.name.split(" ")[0]} speaks ${shortName(call.peer.lang)}. Dubash speaks to you in the language you pick.`}
        dark
        full
      >
        <LanguageList dark value={lang} onChange={(c) => { setLang(c); setPicking(false); }} />
      </Sheet>
    </View>
  );
}

// --- shared bits ---------------------------------------------------------------

type Actions = Record<"mic" | "camera" | "flip" | "speaker" | "captions" | "language" | "chat" | "end", () => void>;

interface Shared {
  call: ActiveCall;
  peer?: Participant;
  status: string;
  ringing: boolean;
  reconnecting: boolean;
  translatorOn: boolean;
  peerLang: string;
  myLang: string;
  captions: Caption[];
  captionsOn: boolean;
  mic: boolean;
  unread: number;
  actions: Actions;
}

/** One floating call control. `on` = the white "engaged" state (muted, speaker on, captions on…). */
function Control({
  icon,
  label,
  onPress,
  on,
  danger,
  size: d = size.callControl,
  caption,
  badge,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  on?: boolean;
  danger?: boolean;
  size?: number;
  /** Visible text under the button (voice layout). */
  caption?: string;
  /** Unread count (chat). */
  badge?: number;
}) {
  const bg = danger ? colors.danger : on ? colors.glassActive : colors.glassLight;
  const fg = danger ? colors.white : on ? colors.forest : colors.onDark;
  return (
    <View style={styles.controlWrap}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={on !== undefined ? { selected: on } : undefined}
        onPress={onPress}
        scaleTo={0.9}
        style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}
      >
        <Icon name={icon} size={Math.round(d * 0.4)} color={fg} strokeWidth={danger ? 2.25 : 2} />
        {badge ? (
          <View style={styles.badge} accessibilityElementsHidden importantForAccessibility="no">
            <Text style={styles.badgeText}>{badge > 9 ? "9+" : badge}</Text>
          </View>
        ) : null}
      </PressableScale>
      {caption && <Text style={styles.controlCaption} numberOfLines={1}>{caption}</Text>}
    </View>
  );
}

/** Discreet translation status: "Live translation" once the translator is in the room. */
function TranslationStatus({ on, reconnecting }: { on: boolean; reconnecting: boolean }) {
  if (reconnecting) {
    return (
      <View style={[styles.statusPill, { backgroundColor: colors.warningSoft }]} accessibilityRole="alert">
        <ActivityIndicator size="small" color={colors.warning} />
        <Text style={[styles.statusText, { color: colors.warning }]}>Reconnecting…</Text>
      </View>
    );
  }
  return (
    <View style={styles.statusPill} accessibilityLabel={on ? "Live translation on" : "Translator starting"}>
      {on ? <LiveDot size={7} /> : <ActivityIndicator size="small" color={colors.onDarkMuted} />}
      <Text style={styles.statusText}>{on ? "Live translation" : "Translator starting…"}</Text>
    </View>
  );
}

function LanguageChip({ peerLang, myLang, onPress, live }: { peerLang: string; myLang: string; onPress: () => void; live?: boolean }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Speaks ${peerLang}, you hear ${myLang}${live ? ", live translation on" : ""}. Change language`}
      onPress={onPress}
      style={styles.langChip}
    >
      {live ? <LiveDot size={7} /> : <Icon name="languages" size={15} color={colors.live} />}
      <Text style={styles.langChipText} numberOfLines={1}>
        Speaks {peerLang} · you hear {myLang}
      </Text>
      <Icon name="chevronDown" size={14} color={colors.onDarkMuted} />
    </PressableScale>
  );
}

function CaptionsPanel({ items, peerName, myLang }: { items: Caption[]; peerName: string; myLang: string }) {
  return (
    <View style={styles.captions} accessibilityLiveRegion="polite" accessibilityLabel="Live captions">
      <View style={styles.captionsHead}>
        <Icon name="captions" size={14} color={colors.live} />
        <Text style={styles.captionsLabel}>Captions · {myLang}</Text>
      </View>
      {items.length === 0 ? (
        <Text style={styles.captionsEmpty}>What {peerName} says appears here, in {myLang}.</Text>
      ) : (
        items.map((c, i) => (
          <Text key={c.id} style={[styles.caption, i < items.length - 1 && styles.captionOld]}>
            {c.text}
          </Text>
        ))
      )}
    </View>
  );
}

/** Avatar with a soft mint halo while the other person is talking (LiveKit active-speaker). */
function PeerAvatar({ participant, name, size: d, ringing }: { participant?: Participant; name: string; size: number; ringing: boolean }) {
  return (
    <View style={{ width: d + 48, height: d + 48, alignItems: "center", justifyContent: "center" }}>
      {participant ? <SpeakingHalo participant={participant} size={d} /> : ringing ? <RingingHalo size={d} /> : null}
      <Avatar name={name} size={d} dark />
    </View>
  );
}

function SpeakingHalo({ participant, size: d }: { participant: Participant; size: number }) {
  const speaking = useIsSpeaking(participant);
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: speaking ? 1 : 0, duration: speaking ? 180 : 420, useNativeDriver: true }).start();
  }, [speaking, v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.halo,
        { width: d + 28, height: d + 28, borderRadius: (d + 28) / 2, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] },
      ]}
    />
  );
}

function RingingHalo({ size: d }: { size: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ripple,
        { width: d, height: d, borderRadius: d / 2, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }] },
      ]}
    />
  );
}

// --- voice call -----------------------------------------------------------------

function VoiceLayout(p: Shared & { speaker: boolean }) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  // Six labelled controls must fit a 360 dp phone.
  const control = Math.min(size.callControl, Math.floor((width - 2 * gutter - 5 * space[2]) / 6));
  const avatar = height < 760 ? 112 : 136;
  return (
    <LinearGradient colors={[colors.forest, colors.pine]} style={[styles.fill, { paddingTop: insets.top + space[3] }]}>
      <View style={styles.voiceTopBar}>
        <TranslationStatus on={p.translatorOn} reconnecting={p.reconnecting} />
      </View>

      <View style={styles.voiceCenter}>
        <PeerAvatar participant={p.peer} name={p.call.peer.name} size={avatar} ringing={p.ringing} />
        <Text style={styles.voiceName} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{p.call.peer.name}</Text>
        <Text style={styles.voiceStatus} accessibilityLiveRegion="polite">{p.status}</Text>
        <LanguageChip peerLang={p.peerLang} myLang={p.myLang} onPress={p.actions.language} />
      </View>

      <View style={styles.voiceBottom}>
        {p.captionsOn && (!p.ringing || p.captions.length > 0) && (
          <CaptionsPanel items={p.captions} peerName={p.call.peer.name.split(" ")[0]} myLang={p.myLang} />
        )}
        <View style={[styles.dock, { marginBottom: insets.bottom + space[4] }]}>
          <Control size={control} icon={p.mic ? "mic" : "micOff"} label={p.mic ? "Mute" : "Unmute"} caption={p.mic ? "Mute" : "Unmute"} on={!p.mic} onPress={p.actions.mic} />
          <Control size={control} icon="speaker" label={p.speaker ? "Speaker on" : "Speaker"} caption="Speaker" on={p.speaker} onPress={p.actions.speaker} />
          <Control size={control} icon="video" label="Turn on video" caption="Video" onPress={p.actions.camera} />
          <Control size={control} icon={p.captionsOn ? "captions" : "captionsOff"} label={p.captionsOn ? "Hide captions" : "Show captions"} caption="Captions" on={p.captionsOn} onPress={p.actions.captions} />
          <Control size={control} icon="chat" label={p.unread ? `Chat, ${p.unread} unread` : "Chat"} caption="Chat" badge={p.unread} onPress={p.actions.chat} />
          <Control size={control} icon="phoneEnd" label="End call" caption="End" danger onPress={p.actions.end} />
        </View>
      </View>
    </LinearGradient>
  );
}

// --- FaceTime-style video call --------------------------------------------------

type Corner = "tl" | "tr" | "bl" | "br";

function VideoLayout(
  p: Shared & { remoteVideo?: TrackReference; localVideo?: TrackReference; camera: boolean; mirror: boolean },
) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Six controls must fit a 360 dp phone: shrink the buttons rather than wrap.
  const control = Math.min(size.callControl, Math.floor((width - 2 * gutter - 2 * space[3] - 5 * space[2]) / 6));
  // While ringing with our own camera on, our camera fills the screen (like FaceTime).
  const selfIsStage = !p.remoteVideo && !p.peer && !!p.localVideo;
  // The self view parks clear of the top overlay and of the captions + controls.
  const [topH, setTopH] = useState(insets.top + 120);
  const [bottomH, setBottomH] = useState(insets.bottom + 100);

  return (
    <View style={styles.fill}>
      {p.remoteVideo ? (
        <VideoTrack trackRef={p.remoteVideo} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : selfIsStage && p.localVideo ? (
        <VideoTrack trackRef={p.localVideo} style={StyleSheet.absoluteFill} objectFit="cover" mirror={p.mirror} />
      ) : (
        <LinearGradient colors={[colors.forest, colors.pine]} style={[StyleSheet.absoluteFill, styles.center, { paddingTop: topH, paddingBottom: bottomH }]}>
          <PeerAvatar participant={p.peer} name={p.call.peer.name} size={128} ringing={p.ringing} />
        </LinearGradient>
      )}

      <LinearGradient
        colors={[colors.scrimStrong, "transparent"]}
        style={[styles.videoTop, { paddingTop: insets.top + space[3] }]}
        pointerEvents="box-none"
      >
        <View onLayout={(e) => setTopH(e.nativeEvent.layout.y + e.nativeEvent.layout.height)} style={styles.videoTopInner} pointerEvents="box-none">
          <Text style={styles.videoName} numberOfLines={1} accessibilityRole="header">{p.call.peer.name}</Text>
          <Text style={styles.videoStatus} accessibilityLiveRegion="polite">{p.status}</Text>
          {/* In the header, where the self view can never cover it. */}
          {p.peer && !p.remoteVideo && !selfIsStage && (
            <View style={styles.camOff}>
              <Icon name="videoOff" size={14} color={colors.onDarkMuted} />
              <Text style={styles.camOffText}>{p.call.peer.name.split(" ")[0]}’s camera is off</Text>
            </View>
          )}
          <View style={styles.videoChips}>
            {(p.reconnecting || !p.translatorOn) && <TranslationStatus on={p.translatorOn} reconnecting={p.reconnecting} />}
            <LanguageChip peerLang={p.peerLang} myLang={p.myLang} onPress={p.actions.language} live={p.translatorOn && !p.reconnecting} />
          </View>
        </View>
      </LinearGradient>

      {p.localVideo && !selfIsStage && <SelfView track={p.localVideo} mirror={p.mirror} top={topH} bottom={bottomH} />}

      <LinearGradient
        colors={["transparent", colors.scrim]}
        style={styles.videoBottom}
        pointerEvents="box-none"
        onLayout={(e) => setBottomH(e.nativeEvent.layout.height - space[10])}
      >
        {p.captionsOn && p.captions.length > 0 && (
          <CaptionsPanel items={p.captions} peerName={p.call.peer.name.split(" ")[0]} myLang={p.myLang} />
        )}
        <View style={[styles.dock, styles.dockVideo, { marginBottom: insets.bottom + space[4] }]}>
          <Control size={control} icon={p.mic ? "mic" : "micOff"} label={p.mic ? "Mute" : "Unmute"} on={!p.mic} onPress={p.actions.mic} />
          <Control size={control} icon={p.camera ? "video" : "videoOff"} label={p.camera ? "Turn camera off" : "Turn camera on"} on={!p.camera} onPress={p.actions.camera} />
          <Control size={control} icon="switchCamera" label="Switch camera" onPress={p.actions.flip} />
          <Control size={control} icon={p.captionsOn ? "captions" : "captionsOff"} label={p.captionsOn ? "Hide captions" : "Show captions"} on={p.captionsOn} onPress={p.actions.captions} />
          {/* Language stays one tap away on the header chip. */}
          <Control size={control} icon="chat" label={p.unread ? `Chat, ${p.unread} unread` : "Chat"} badge={p.unread} onPress={p.actions.chat} />
          <Control size={control} icon="phoneEnd" label="End call" danger onPress={p.actions.end} />
        </View>
      </LinearGradient>
    </View>
  );
}

type Spots = Record<Corner, { x: number; y: number }>;

/** Gesture state for the self view, kept outside React: drag anywhere, snap to the nearest corner, tap to move across. */
class PipController {
  pos: Animated.ValueXY;
  handlers: ReturnType<typeof PanResponder.create>["panHandlers"];
  private corner: Corner = "tr";
  private spots: Spots;

  constructor(spots: Spots, private w: number, private h: number) {
    this.spots = spots;
    this.pos = new Animated.ValueXY(spots.tr);
    this.handlers = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        this.pos.setOffset(this.spots[this.corner]);
        this.pos.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: this.pos.x, dy: this.pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_e, g) => {
        this.pos.flattenOffset();
        if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) return this.toggle();
        const sp = this.spots;
        const from = sp[this.corner];
        const cx = from.x + g.dx + this.w / 2;
        const cy = from.y + g.dy + this.h / 2;
        const midX = (sp.tl.x + sp.tr.x + this.w) / 2;
        const midY = (sp.tl.y + sp.bl.y + this.h) / 2;
        this.snap(`${cy < midY ? "t" : "b"}${cx < midX ? "l" : "r"}` as Corner);
      },
      onPanResponderTerminate: () => {
        this.pos.flattenOffset();
        this.snap(this.corner);
      },
    }).panHandlers;
  }

  snap(c: Corner, bounciness = 7) {
    this.corner = c;
    Animated.spring(this.pos, { toValue: this.spots[c], useNativeDriver: false, speed: 18, bounciness }).start();
  }

  toggle = () => this.snap(({ tl: "tr", tr: "tl", bl: "br", br: "bl" } as const)[this.corner]);

  /** Screen size or insets changed: keep the same corner. */
  resize(spots: Spots) {
    this.spots = spots;
    this.snap(this.corner, 4);
  }
}

function SelfView({ track, mirror, top: topEdge, bottom: bottomEdge }: { track: TrackReference; mirror: boolean; top: number; bottom: number }) {
  const { width, height } = useWindowDimensions();
  const w = size.pipWidth;
  const h = size.pipHeight;

  const spots = useMemo((): Spots => {
    const left = space[4];
    const right = width - w - space[4];
    const top = topEdge + space[3]; // below the name / status overlay
    const bottom = Math.max(top, height - bottomEdge - h - space[3]); // above captions and controls
    return { tl: { x: left, y: top }, tr: { x: right, y: top }, bl: { x: left, y: bottom }, br: { x: right, y: bottom } };
  }, [width, height, topEdge, bottomEdge, w, h]);

  const [pip] = useState(() => new PipController(spots, w, h));
  useEffect(() => pip.resize(spots), [pip, spots]);

  return (
    <Animated.View
      {...pip.handlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel="Move your preview"
      accessibilityHint="Drag to any corner, or tap to move it across"
      onAccessibilityTap={pip.toggle}
      style={[styles.pip, { width: w, height: h, transform: pip.pos.getTranslateTransform() }]}
    >
      <VideoTrack trackRef={track} style={StyleSheet.absoluteFill} objectFit="cover" mirror={mirror} />
    </Animated.View>
  );
}

function Wrapping() {
  return (
    <View style={styles.wrapping} accessibilityViewIsModal accessibilityLiveRegion="assertive">
      <View style={styles.wrappingIcon}>
        <Icon name="summary" size={28} color={colors.forest} />
      </View>
      <Text style={styles.wrappingTitle}>Ending call</Text>
      <Text style={styles.wrappingBody}>Writing a summary of what you agreed, in both languages…</Text>
      <ActivityIndicator color={colors.live} style={{ marginTop: space[2] }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.pine },
  fill: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center", gap: space[3] },

  statusPill: { flexDirection: "row", alignItems: "center", gap: space[2], paddingVertical: 6, paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: colors.glassLight, alignSelf: "center" },
  statusText: { color: colors.onDarkMuted, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  langChip: { flexDirection: "row", alignItems: "center", gap: space[2], backgroundColor: colors.glassLight, borderRadius: radius.pill, paddingVertical: space[2], paddingHorizontal: space[3], borderWidth: 1, borderColor: colors.glassBorder, maxWidth: 320 },
  langChipText: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, flexShrink: 1 },

  controlWrap: { alignItems: "center", gap: 6 },
  badge: { position: "absolute", top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: colors.live, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.forest },
  badgeText: { color: colors.forest, fontFamily: fonts.heavy, fontSize: 10, lineHeight: 12 },
  controlCaption: { color: colors.onDarkMuted, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  dock: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginHorizontal: gutter - space[1], paddingHorizontal: space[2] },
  dockVideo: { alignItems: "center", paddingVertical: space[3], paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },

  captions: { marginHorizontal: gutter, backgroundColor: colors.glass, borderRadius: radius.lg, padding: space[4], gap: space[2], borderWidth: 1, borderColor: colors.glassBorder },
  captionsHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  captionsLabel: { color: colors.live, fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, textTransform: "uppercase" },
  captionsEmpty: { color: colors.onDarkFaint, fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  caption: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: 19, lineHeight: scriptLineHeight(19), letterSpacing: -0.1 },
  captionOld: { color: colors.onDarkFaint, fontSize: 16, lineHeight: scriptLineHeight(16), fontFamily: fonts.medium },

  halo: { position: "absolute", borderWidth: 3, borderColor: colors.live },
  ripple: { position: "absolute", borderWidth: 2, borderColor: colors.sage },

  voiceTopBar: { alignItems: "center", paddingHorizontal: gutter },
  voiceCenter: { flex: 1, alignItems: "center", justifyContent: "center", gap: space[2], paddingHorizontal: gutter },
  voiceName: { color: colors.onDark, fontSize: 30, lineHeight: 36, letterSpacing: -0.8, fontFamily: fonts.bold, marginTop: space[2], textAlign: "center" },
  voiceStatus: { color: colors.onDarkMuted, fontSize: 16, lineHeight: 22, fontFamily: fonts.medium, fontVariant: ["tabular-nums"], marginBottom: space[2] },
  voiceBottom: { gap: space[5] },

  camOff: { flexDirection: "row", alignItems: "center", gap: 6 },
  camOffText: { color: colors.onDarkMuted, fontSize: 14, fontFamily: fonts.medium },
  videoTop: { position: "absolute", top: 0, left: 0, right: 0, paddingBottom: space[10], paddingHorizontal: gutter },
  videoTopInner: { alignItems: "center", gap: 2 },
  videoName: { color: colors.onDark, fontSize: 22, lineHeight: 28, fontFamily: fonts.bold, letterSpacing: -0.4 },
  videoStatus: { color: colors.onDarkMuted, fontSize: 14, lineHeight: 20, fontFamily: fonts.medium, fontVariant: ["tabular-nums"] },
  videoChips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: space[2], marginTop: space[2] },
  pip: { position: "absolute", left: 0, top: 0, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.pineRaised },
  videoBottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: space[10], gap: space[3] },

  wrapping: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrimStrong, alignItems: "center", justifyContent: "center", gap: space[3], padding: space[8] },
  wrappingIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.live, alignItems: "center", justifyContent: "center", marginBottom: space[2] },
  wrappingTitle: { color: colors.onDark, fontSize: 22, lineHeight: 28, fontFamily: fonts.bold },
  wrappingBody: { color: colors.onDarkMuted, fontSize: 15, textAlign: "center", lineHeight: 22, fontFamily: fonts.medium, maxWidth: 300 },
});
