/** Auto-growing message field + send, matching the web composer. */
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { CHAT_MAX_CHARS, type ChatClient } from "./shared/client";
import { Icon } from "../components/Icon";
import { PressableScale } from "../components/ui";
import { colors, fonts, radius, space } from "../theme";

const MAX_HEIGHT = 6 * 22 + 22; // about six lines

export function ChatComposer({ chat, placeholder }: { chat: ChatClient | null; placeholder: string }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const left = CHAT_MAX_CHARS - text.length;
  const canSend = Boolean(chat && text.trim());

  function send() {
    if (!chat || !text.trim()) return;
    chat.send(text);
    setText("");
  }

  return (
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
});
