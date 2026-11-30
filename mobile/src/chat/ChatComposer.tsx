/** Auto-growing message field + send (or record a voice note), matching the web composer. */
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { CHAT_MAX_CHARS, type ChatClient, type Recording } from "./shared/client";
import { useVoiceRecorder } from "./voice/useVoiceRecorder";
import { PreviewBar, RecordingBar } from "./voice/RecorderBar";
import { stopVoice } from "./voice/player";
import { Icon } from "../components/Icon";
import { PressableScale } from "../components/ui";
import { colors, fonts, radius, space } from "../theme";

const MAX_HEIGHT = 6 * 22 + 22; // about six lines

export function ChatComposer({ chat, placeholder, holdMic }: { chat: ChatClient | null; placeholder: string; holdMic: () => () => void }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const left = CHAT_MAX_CHARS - text.length;
  const canSend = Boolean(chat && text.trim());
  const micRelease = useRef<(() => void) | null>(null);
  const takeMic = useCallback(() => {
    stopVoice();
    micRelease.current ??= holdMic();
  }, [holdMic]);
  const giveMic = useCallback(() => {
    micRelease.current?.();
    micRelease.current = null;
  }, []);
  useEffect(() => giveMic, [giveMic]);
  const rec = useVoiceRecorder({ onStart: takeMic });
  const sendVoice = useCallback(
    (r: Recording) => {
      chat?.sendVoice(r);
      giveMic();
    },
    [chat, giveMic],
  );

  if (rec.status === "recording") {
    return (
      <RecordingBar
        elapsed={rec.elapsed}
        levels={rec.levels}
        onCancel={() => {
          void rec.cancel().then(giveMic);
        }}
        onStop={() => void rec.stop()}
        onSend={() => void rec.stopAndSend(sendVoice)}
      />
    );
  }
  if (rec.status === "preview" && rec.preview) {
    const r = rec.preview;
    return (
      <PreviewBar
        rec={r}
        onDiscard={() => {
          rec.clearPreview();
          giveMic();
        }}
        onSend={() => {
          rec.clearPreview();
          sendVoice(r);
        }}
      />
    );
  }
  const notice = rec.status === "denied" ? "Microphone access is off. Allow it for Dubash in Settings to record." : rec.error;
  const showMic = Boolean(chat?.voiceSupported) && !text.trim();

  function send() {
    if (!chat || !text.trim()) return;
    chat.send(text);
    setText("");
  }

  return (
    <View>
    {notice ? (
      <View style={styles.notice} accessibilityRole="alert">
        <Icon name="alert" size={15} color={colors.warningOnDark} />
        <Text style={styles.noticeText}>{notice}</Text>
        <Pressable onPress={rec.dismiss} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={8}>
          <Icon name="close" size={15} color={colors.warningOnDark} />
        </Pressable>
      </View>
    ) : null}
    <View style={styles.wrap}>
      <TextInput
        // Multiline fields grow by themselves between min and max height.
        style={[styles.input, focused && { borderColor: colors.live }]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={text}
        onChangeText={(v) => {
          setText(v);
          if (v) chat?.typing();
        }}
        placeholder={placeholder}
        placeholderTextColor={colors.onDarkFaint}
        multiline
        maxLength={CHAT_MAX_CHARS}
        accessibilityLabel="Message"
        editable={Boolean(chat)}
        textAlignVertical="center"
      />
      {left < 200 && <Text style={styles.count} accessibilityLiveRegion="polite">{left}</Text>}
      {showMic ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Record a voice note"
          onPress={() => void rec.start()}
          disabled={rec.status === "starting"}
          scaleTo={0.9}
          style={[styles.send, styles.mic]}
        >
          {rec.status === "starting" ? <ActivityIndicator size="small" color={colors.live} /> : <Icon name="mic" size={20} color={colors.live} strokeWidth={2.25} />}
        </PressableScale>
      ) : (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Send message"
          accessibilityState={{ disabled: !canSend }}
          onPress={send}
          disabled={!canSend}
          scaleTo={0.9}
          style={styles.send}
        >
          <Icon name="sendUp" size={20} color={colors.forest} strokeWidth={2.25} />
        </PressableScale>
      )}
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "flex-end", gap: space[2], paddingHorizontal: space[3], paddingTop: space[2], paddingBottom: space[3], borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: MAX_HEIGHT,
    outlineWidth: 0,
    paddingHorizontal: space[4],
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: radius.lg + 2,
    borderWidth: 1,
    borderColor: colors.pineLine,
    backgroundColor: colors.pine,
    color: colors.onDark,
    fontFamily: fonts.medium,
    fontSize: 16,
    lineHeight: 22,
  },
  count: { alignSelf: "center", color: colors.onDarkFaint, fontFamily: fonts.semibold, fontSize: 12 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.live, alignItems: "center", justifyContent: "center" },
  mic: { backgroundColor: colors.pineRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  notice: { flexDirection: "row", alignItems: "center", gap: space[2], marginHorizontal: space[3], marginBottom: space[2], paddingVertical: space[2], paddingHorizontal: space[3], borderRadius: radius.md, backgroundColor: colors.warningOnDarkSoft },
  noticeText: { flex: 1, color: colors.warningOnDark, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
});
