/**
 * In-call chat on Android: a full-screen view slid over the call. It lives
 * inside InCall (not a route), so LiveKitRoom, the tracks and the audio session
 * are never touched by opening or closing it. Chat state is in ChatClient at
 * call level; this view only renders it.
 */
import { VideoTrack, type TrackReference } from "@livekit/react-native";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { displayFor, voiceDisplayFor, type ChatClient, type ChatMessage, type ChatState } from "./shared/client";
import { callMicHeld, subscribeCallMic } from "./voice/callMic";
import { onPlaybackActive } from "./voice/player";
import { ChatBubble, TypingBubble, time } from "./ChatBubble";
import { ChatComposer } from "./ChatComposer";
import { Icon } from "../components/Icon";
import { Avatar, LiveDot, PressableScale } from "../components/ui";
import { getLanguage } from "../lib/languages";
import { colors, fonts, motion, radius, space } from "../theme";

const GROUP_GAP_MS = 2 * 60_000;
const STAMP_GAP_MS = 15 * 60_000;
const langName = (code?: string | null) => (code ? (getLanguage(code)?.name ?? code) : "");

export function ChatSheet({
  open,
  onClose,
  chat,
  state,
  myLang,
  peerName,
  peerLang,
  status,
  offline,
  remoteVideo,
  holdMic,
}: {
  open: boolean;
  onClose: () => void;
  chat: ChatClient | null;
  state: ChatState;
  myLang: string;
  peerName: string;
  peerLang: string;
  /** Call timer or ringing status, for the compact call indicator. */
  status: string;
  offline: boolean;
  /** Their camera, shown as a small floating preview (same track, no new media). */
  remoteVideo?: TrackReference;
  /** Pause the call mic while a voice note records or plays; returns the release. */
  holdMic: () => () => void;
}) {
  const micHeld = useSyncExternalStore(subscribeCallMic, callMicHeld);
  // A voice note playing out loud must not leak into the live call.
  useEffect(() => {
    let release: (() => void) | null = null;
    onPlaybackActive((active) => {
      if (active && !release) release = holdMic();
      else if (!active && release) {
        release();
        release = null;
      }
    });
    return () => {
      onPlaybackActive(null);
      release?.();
    };
  }, [holdMic]);
  const insets = useSafeAreaInsets();
  const [slide] = useState(() => new Animated.Value(0));
  // Mount on first open, then stay mounted so the scroll position survives.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const atBottom = useRef(true);
  const [newBelow, setNewBelow] = useState(0);
  const [copied, setCopied] = useState(0);
  const count = useRef(state.messages.length);

  // Slide in and out.
  useEffect(() => {
    Animated.timing(slide, {
      toValue: open ? 1 : 0,
      duration: open ? motion.duration.slow : motion.duration.base,
      easing: open ? Easing.bezier(...(motion.easing.out as [number, number, number, number])) : Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [open, slide]);

  useEffect(() => {
    chat?.setVisible(open);
  }, [chat, open]);
  useEffect(() => {
    if (open && state.unread) chat?.markRead();
  }, [chat, open, state.unread]);

  // Android back returns to the call.
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  // Follow new messages only when the reader is at the bottom (or sent it).
  useEffect(() => {
    const added = state.messages.length - count.current;
    count.current = state.messages.length;
    if (added <= 0) return;
    const mine = state.messages.at(-1)?.from === state.me;
    if (atBottom.current || mine) requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    else setNewBelow((n) => n + added);
  }, [state.messages, state.me]);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    atBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 48;
    if (atBottom.current && newBelow) setNewBelow(0);
  }

  if (!mounted) return null;

  const typing = Object.keys(state.typing).filter((id) => id !== state.me).length > 0;
  // Messages that arrived before a language switch: one quiet offer, not a label on each.
  const untranslated = state.messages.filter(
    (m) => m.id && (m.kind === "voice" ? voiceDisplayFor(m, state.me, myLang).state : displayFor(m, state.me, myLang).state) === "available",
  );
  const first = peerName.split(" ")[0];
  const mineLang = myLang === "none" ? "" : langName(myLang);

  return (
    <Animated.View
      pointerEvents={open ? "auto" : "none"}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      accessibilityViewIsModal={open}
      style={[
        StyleSheet.absoluteFill,
        styles.root,
        {
          opacity: slide,
          transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) }],
        },
      ]}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={[styles.head, { paddingTop: insets.top + space[2] }]}>
          <View style={styles.headRow}>
            <PressableScale accessibilityRole="button" accessibilityLabel="Back to the call" onPress={onClose} style={styles.back}>
              <Icon name="chevronLeft" size={22} color={colors.onDark} />
              <Text style={styles.backText}>Call</Text>
            </PressableScale>
            {/* Compact call indicator: the call is still live underneath. */}
            <Pressable accessibilityRole="button" accessibilityLabel={`Call in progress, ${status}. Return to call`} onPress={onClose} style={styles.livePill}>
              <LiveDot size={7} />
              <Text style={styles.livePillText}>{status}</Text>
            </Pressable>
            <View style={{ flex: 1 }} />
            {remoteVideo && (
              <Pressable accessibilityLabel="Return to video" onPress={onClose} style={styles.preview}>
                <VideoTrack trackRef={remoteVideo} style={StyleSheet.absoluteFill} objectFit="cover" />
              </Pressable>
            )}
          </View>
          <View style={styles.peer}>
            <Avatar name={peerName} dark size={40} />
            <View style={{ flex: 1 }}>
              <Text style={styles.peerName} numberOfLines={1} accessibilityRole="header">{peerName}</Text>
              <Text style={styles.peerLang} numberOfLines={1}>
                {peerLang ? `Speaks ${langName(peerLang)} · ` : ""}
                {mineLang ? `you read ${mineLang}` : "you read originals"}
              </Text>
            </View>
          </View>
        </View>

        {(offline || state.status === "waiting") && (
          <View style={styles.banner} accessibilityRole="alert">
            <Icon name={offline ? "offline" : "loader"} size={16} color={colors.warningOnDark} />
            <Text style={styles.bannerText}>
              {offline ? "Reconnecting… messages send when you’re back." : "Waiting for the translator to join. Messages will send when it does."}
            </Text>
          </View>
        )}
        {micHeld && (
          <View style={[styles.banner, styles.bannerQuiet]} accessibilityLiveRegion="polite">
            <Icon name="micOff" size={16} color={colors.onDarkMuted} />
            <Text style={[styles.bannerText, { color: colors.onDarkMuted }]}>Your call mic is paused while the voice note plays or records.</Text>
          </View>
        )}

        <FlatList
          ref={listRef}
          data={state.messages}
          keyExtractor={(m) => m.key}
          style={{ flex: 1 }}
          contentContainerStyle={[styles.list, state.messages.length === 0 && { flexGrow: 1, justifyContent: "center" }]}
          onScroll={onScroll}
          scrollEventThrottle={64}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          removeClippedSubviews
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Icon name="chat" size={26} color={colors.live} />
              </View>
              <Text style={styles.emptyTitle}>Type or speak in {mineLang || "your language"}</Text>
              <Text style={styles.emptyBody}>
                Each message and voice note is translated for {first} as you send it. You can always see or hear the original.
              </Text>
            </View>
          }
          renderItem={({ item: m, index: i }) => {
            const prev = state.messages[i - 1];
            const next = state.messages[i + 1];
            const startsGroup = !prev || prev.from !== m.from || m.ts - prev.ts > GROUP_GAP_MS;
            const endsGroup = !next || next.from !== m.from || next.ts - m.ts > GROUP_GAP_MS;
            return (
              <>
                {(!prev || m.ts - prev.ts > STAMP_GAP_MS) && <Text style={styles.stamp}>{time(m.ts)}</Text>}
                <ChatBubble
                  m={m}
                  me={state.me}
                  myLang={myLang}
                  sender={first}
                  startsGroup={startsGroup}
                  endsGroup={endsGroup}
                  groupTranslated={!endsGroup && !!next && displayFor(next, state.me, myLang).state === "translated"}
                  chat={chat}
                  onCopied={() => {
                    setCopied(Date.now());
                    setTimeout(() => setCopied(0), 1600);
                  }}
                />
              </>
            );
          }}
          ListFooterComponent={typing ? <TypingBubble /> : undefined}
        />

        {newBelow > 0 && (
          <PressableScale
            accessibilityRole="button"
            onPress={() => {
              listRef.current?.scrollToEnd({ animated: true });
              setNewBelow(0);
            }}
            style={styles.jump}
          >
            <Text style={styles.jumpText}>{newBelow === 1 ? "1 new message" : `${newBelow} new messages`}</Text>
            <Icon name="chevronDown" size={16} color={colors.forest} />
          </PressableScale>
        )}

        {copied > 0 && (
          <View style={styles.copied} accessibilityLiveRegion="polite" pointerEvents="none">
            <Icon name="checkCircle" size={16} color={colors.live} />
            <Text style={styles.copiedText}>Copied</Text>
          </View>
        )}

        {untranslated.length > 0 && (
          <PressableScale
            accessibilityRole="button"
            onPress={() => untranslated.forEach((m) => chat?.translate(m.id!, myLang))}
            style={styles.offer}
          >
            <Icon name="languages" size={16} color={colors.live} />
            <Text style={styles.offerText} numberOfLines={1}>
              {untranslated.length === 1 ? "1 earlier message isn’t" : `${untranslated.length} earlier messages aren’t`} in {mineLang} · Translate
            </Text>
          </PressableScale>
        )}

        <View style={{ paddingBottom: insets.bottom }}>
          <ChatComposer chat={chat} placeholder={mineLang ? `Message in ${mineLang}` : "Message"} holdMic={holdMic} />
        </View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.forest, zIndex: 30, elevation: 30 },
  head: { paddingHorizontal: space[3], paddingBottom: space[3], borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine, gap: space[3] },
  headRow: { flexDirection: "row", alignItems: "center", gap: space[2], minHeight: 44 },
  back: { flexDirection: "row", alignItems: "center", height: 40, paddingLeft: space[1], paddingRight: space[3], borderRadius: radius.pill, backgroundColor: colors.pine },
  backText: { color: colors.onDark, fontFamily: fonts.bold, fontSize: 15 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: colors.glassLight },
  livePillText: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: 13, fontVariant: ["tabular-nums"] },
  preview: { width: 44, height: 60, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.pine, borderWidth: 1, borderColor: colors.glassBorder },
  peer: { flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[1] },
  peerName: { color: colors.onDark, fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
  peerLang: { color: colors.onDarkMuted, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  banner: { flexDirection: "row", alignItems: "center", gap: space[2], marginHorizontal: space[3], marginTop: space[3], padding: space[3], borderRadius: radius.md, backgroundColor: colors.warningOnDarkSoft },
  bannerQuiet: { backgroundColor: colors.pineRaised },
  bannerText: { flex: 1, color: colors.warningOnDark, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  list: { paddingHorizontal: space[3], paddingTop: space[2], paddingBottom: space[3] },
  stamp: { alignSelf: "center", marginTop: space[4], marginBottom: space[1], color: colors.onDarkFaint, fontFamily: fonts.semibold, fontSize: 12 },
  empty: { alignItems: "center", gap: space[2], paddingHorizontal: space[8] },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.pineRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine, alignItems: "center", justifyContent: "center", marginBottom: space[1] },
  emptyTitle: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, textAlign: "center" },
  emptyBody: { color: colors.onDarkMuted, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, textAlign: "center" },
  offer: { flexDirection: "row", alignItems: "center", alignSelf: "center", gap: space[2], marginBottom: space[2], height: 36, paddingHorizontal: space[4], borderRadius: radius.pill, backgroundColor: colors.pineRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine, maxWidth: "92%" },
  offerText: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: 13 },
  copied: { position: "absolute", alignSelf: "center", top: "45%", flexDirection: "row", alignItems: "center", gap: space[2], height: 40, paddingHorizontal: space[4], borderRadius: radius.pill, backgroundColor: colors.pine, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  copiedText: { color: colors.onDark, fontFamily: fonts.semibold, fontSize: 14 },
  jump: { position: "absolute", alignSelf: "center", bottom: 96, flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: space[4], borderRadius: radius.pill, backgroundColor: colors.live },
  jumpText: { color: colors.forest, fontFamily: fonts.bold, fontSize: 13 },
});
