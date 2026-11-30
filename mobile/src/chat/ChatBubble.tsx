/**
 * One chat message, Messages-style. Same states and wording as the web
 * (frontend/web/src/app/call/room/ChatView.tsx), from the shared client's
 * displayFor / outgoingStatus / linkify. Text is rendered as text, never HTML.
 */
import { memo, useState, type ReactNode } from "react";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { displayFor, linkify, outgoingStatus, voiceDisplayFor, type ChatClient, type ChatMessage } from "./shared/client";
import { VoiceNote } from "./voice/VoiceNote";
import { Icon } from "../components/Icon";
import { getLanguage } from "../lib/languages";
import { colors, fonts, radius, scriptLineHeight, space } from "../theme";

const langName = (code?: string | null) => (code ? (getLanguage(code)?.name ?? code) : "");

export function time(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const isLatin = (s: string) => !/[^\u0000-ɏ\s\p{P}\p{S}\p{N}]/u.test(s);

export const ChatBubble = memo(function ChatBubble({
  m,
  me,
  myLang,
  sender,
  startsGroup,
  endsGroup,
  groupTranslated,
  chat,
  onCopied,
}: {
  m: ChatMessage;
  me: string;
  myLang: string;
  sender: string;
  startsGroup: boolean;
  endsGroup: boolean;
  /** The next bubble in this group is translated too: it carries the label. */
  groupTranslated: boolean;
  chat: ChatClient | null;
  onCopied: () => void;
}) {
  if (m.kind === "voice") return <VoiceBubble m={m} me={me} myLang={myLang} sender={sender} startsGroup={startsGroup} endsGroup={endsGroup} chat={chat} />;
  return <TextBubble m={m} me={me} myLang={myLang} sender={sender} startsGroup={startsGroup} endsGroup={endsGroup} groupTranslated={groupTranslated} chat={chat} onCopied={onCopied} />;
});

const VOICE_LINE: Partial<Record<ReturnType<typeof voiceDisplayFor>["state"], string>> = {
  transcribing: "Listening…",
  translating: "Translating…",
  voicing: "Making the translated voice…",
  silent: "No speech found in this voice note",
};

function VoiceBubble({ m, me, myLang, sender, startsGroup, endsGroup, chat }: { m: ChatMessage; me: string; myLang: string; sender: string; startsGroup: boolean; endsGroup: boolean; chat: ChatClient | null }) {
  const mine = m.from === me;
  const status = mine ? outgoingStatus(m) : null;
  const shown = voiceDisplayFor(m, me, myLang);
  const busy = VOICE_LINE[shown.state];
  return (
    <View style={[styles.row, mine ? styles.rowOut : styles.rowIn, startsGroup && styles.first]}>
      {!mine && startsGroup && <Text style={styles.sender}>{sender}</Text>}
      <View
        style={[
          styles.bubble,
          styles.voiceBubble,
          mine ? styles.bubbleOut : styles.bubbleIn,
          !mine && { borderBottomLeftRadius: 6 },
          mine && { borderBottomRightRadius: 6 },
          status === "failed" && styles.bubbleFailed,
        ]}
      >
        <VoiceNote m={m} me={me} myLang={myLang} chat={chat} />
        {m.local?.status === "sending" && <View style={[styles.upload, { width: `${Math.round((m.local.progress ?? 0) * 100)}%` }]} />}
      </View>

      {busy && (
        <View style={styles.meta}>
          {shown.state !== "silent" && <ActivityIndicator size="small" color={colors.onDarkMuted} style={{ transform: [{ scale: 0.7 }] }} />}
          <Text style={styles.metaText}>{busy}</Text>
        </View>
      )}
      {!mine && shown.state === "translated" && endsGroup && (
        <View style={styles.meta}>
          <Icon name="languages" size={13} color={colors.onDarkMuted} />
          <Text style={styles.metaText}>{`Translated from ${langName(m.lang)} · ${time(m.ts)}`}</Text>
        </View>
      )}
      {!mine && shown.state === "textOnly" && (
        <View style={styles.meta}>
          <Icon name="languages" size={13} color={colors.onDarkMuted} />
          <Text style={styles.metaText}>{`No ${langName(myLang)} voice yet: translated text, original voice`}</Text>
        </View>
      )}
      {!mine && (shown.state === "failed" || shown.state === "speechFailed") && m.id && (
        <Meta icon="retry" warn onPress={() => chat?.translate(m.id!, myLang)}>
          {shown.state === "failed" ? "Couldn’t translate · Retry" : "Couldn’t make the translated voice · Retry"}
        </Meta>
      )}
      {!mine && m.voice?.expired && (
        <View style={styles.meta}>
          <Text style={styles.metaText}>This recording is no longer available</Text>
        </View>
      )}
      {!mine && endsGroup && (shown.state === "original" || shown.state === "available") && (
        <View style={styles.meta}>
          <Text style={styles.metaText}>{time(m.ts)}</Text>
        </View>
      )}
      {mine && status === "failed" && (
        <View style={styles.meta}>
          <Meta icon="alert" warn onPress={() => chat?.retry(m.key)}>
            {`${m.local?.error ?? "Not sent"} · Retry`}
          </Meta>
          <Pressable onPress={() => chat?.discard(m.key)} accessibilityRole="button" hitSlop={8}>
            <Text style={[styles.metaText, { marginTop: 4 }]}>Delete</Text>
          </Pressable>
        </View>
      )}
      {mine && status !== "failed" && (status === "sending" || endsGroup) && (
        <View style={styles.meta}>
          <Text style={styles.metaText}>
            {status === "sending"
              ? `Sending…${m.local?.progress ? ` ${Math.round(m.local.progress * 100)}%` : ""}`
              : `${time(m.ts)} · ${status === "read" ? "Read" : status === "delivered" ? "Delivered" : "Sent"}`}
          </Text>
          {(status === "read" || status === "delivered") && <Icon name="checkDouble" size={14} color={status === "read" ? colors.live : colors.onDarkFaint} />}
        </View>
      )}
    </View>
  );
}

function TextBubble({
  m,
  me,
  myLang,
  sender,
  startsGroup,
  endsGroup,
  groupTranslated,
  chat,
  onCopied,
}: {
  m: ChatMessage;
  me: string;
  myLang: string;
  sender: string;
  startsGroup: boolean;
  endsGroup: boolean;
  groupTranslated: boolean;
  chat: ChatClient | null;
  onCopied: () => void;
}) {
  const mine = m.from === me;
  const shown = displayFor(m, me, myLang);
  const [showOriginal, setShowOriginal] = useState(false);
  const text = shown.state === "translated" && showOriginal ? m.text : shown.primary;
  const status = mine ? outgoingStatus(m) : null;
  const toggles = shown.state === "translated";
  const fontSize = 16;
  const lineHeight = isLatin(text) ? 23 : scriptLineHeight(fontSize);

  return (
    <View style={[styles.row, mine ? styles.rowOut : styles.rowIn, startsGroup && styles.first]}>
      {!mine && startsGroup && <Text style={styles.sender}>{sender}</Text>}
      <Pressable
        onPress={toggles ? () => setShowOriginal((v) => !v) : undefined}
        onLongPress={async () => {
          await Clipboard.setStringAsync(text);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onCopied();
        }}
        delayLongPress={350}
        accessibilityRole={toggles ? "button" : "text"}
        accessibilityLabel={toggles ? `${text}. ${showOriginal ? "Original. Tap to show the translation" : `Translated from ${langName(m.lang)}. Tap to show the original`}` : text}
        accessibilityHint="Long press to copy"
        style={({ pressed }) => [
          styles.bubble,
          mine ? styles.bubbleOut : styles.bubbleIn,
          !mine && !startsGroup && { borderTopLeftRadius: 6 },
          !mine && { borderBottomLeftRadius: 6 },
          mine && !startsGroup && { borderTopRightRadius: 6 },
          mine && { borderBottomRightRadius: 6 },
          status === "failed" && styles.bubbleFailed,
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={[styles.text, { lineHeight }, mine ? styles.textOut : styles.textIn, shown.state === "translating" && { color: colors.onDarkMuted }]}>
          {linkify(text).map((part, i) =>
            part.href ? (
              <Text key={i} style={[styles.link, mine ? styles.textOut : { color: colors.live }]} onPress={() => Linking.openURL(part.href!).catch(() => {})} accessibilityRole="link">
                {part.text}
              </Text>
            ) : (
              part.text
            ),
          )}
        </Text>
      </Pressable>

      {!mine && toggles && (showOriginal || !groupTranslated) && (
        <Meta icon="languages" onPress={() => setShowOriginal((v) => !v)}>
          {showOriginal ? `Original ${langName(m.lang)} · Show translation` : `Translated from ${langName(m.lang)} · Show original`}
        </Meta>
      )}
      {!mine && shown.state === "translating" && (
        <View style={styles.meta}>
          <ActivityIndicator size="small" color={colors.onDarkMuted} style={{ transform: [{ scale: 0.7 }] }} />
          <Text style={styles.metaText}>Translating into {langName(myLang)}…</Text>
        </View>
      )}
      {!mine && shown.state === "failed" && m.id && (
        <Meta icon="retry" warn onPress={() => chat?.translate(m.id!, myLang)}>
          Couldn’t translate · Retry
        </Meta>
      )}
      {!mine && endsGroup && (shown.state === "original" || shown.state === "available") && (
        <View style={styles.meta}>
          <Text style={styles.metaText}>{time(m.ts)}</Text>
        </View>
      )}

      {mine && status === "failed" && (
        <Meta icon="alert" warn onPress={() => chat?.retry(m.key)}>
          {`${m.local?.error ?? "Not sent"} · Retry`}
        </Meta>
      )}
      {mine && status !== "failed" && endsGroup && (
        <View style={styles.meta}>
          <Text style={styles.metaText}>
            {status === "sending" ? "Sending…" : `${time(m.ts)} · ${status === "read" ? "Read" : status === "delivered" ? "Delivered" : "Sent"}`}
          </Text>
          {(status === "read" || status === "delivered") && (
            <Icon name="checkDouble" size={14} color={status === "read" ? colors.live : colors.onDarkFaint} />
          )}
        </View>
      )}
    </View>
  );
}

function Meta({ icon, children, onPress, warn }: { icon: "languages" | "retry" | "alert"; children: ReactNode; onPress: () => void; warn?: boolean }) {
  const color = warn ? colors.dangerOnDark : colors.onDarkMuted;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.meta, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={13} color={color} />
      <Text style={[styles.metaText, { color }]}>{children}</Text>
    </Pressable>
  );
}

export function TypingBubble() {
  return (
    <View style={[styles.row, styles.rowIn, styles.first]} accessibilityLabel="Typing">
      <View style={styles.typing}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.dot, { opacity: 0.4 + i * 0.2 }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { maxWidth: "88%", marginTop: 2 },
  rowIn: { alignSelf: "flex-start", alignItems: "flex-start" },
  rowOut: { alignSelf: "flex-end", alignItems: "flex-end" },
  first: { marginTop: space[3] },
  sender: { color: colors.live, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, marginHorizontal: space[3], marginBottom: 3 },
  bubble: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 9, borderRadius: radius.lg },
  bubbleIn: { backgroundColor: colors.pineRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  bubbleOut: { backgroundColor: colors.accent },
  bubbleFailed: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.danger },
  voiceBubble: { paddingLeft: 8, paddingRight: 12, overflow: "hidden" },
  upload: { position: "absolute", left: 0, bottom: 0, height: 3, backgroundColor: colors.live },
  text: { fontFamily: fonts.medium, fontSize: 16 },
  textIn: { color: colors.onDark },
  textOut: { color: colors.white },
  link: { textDecorationLine: "underline" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, marginHorizontal: space[2], minHeight: 18 },
  metaText: { color: colors.onDarkFaint, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  typing: { flexDirection: "row", gap: 4, paddingHorizontal: 14, paddingVertical: 13, borderRadius: radius.lg, borderBottomLeftRadius: 6, backgroundColor: colors.pineRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.onDarkMuted },
});
