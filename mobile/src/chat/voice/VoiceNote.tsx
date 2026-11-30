/**
 * A voice note inside a chat bubble on Android. Same layout, states and wording
 * as the web (frontend/web/src/app/call/room/voice/VoiceNote.tsx).
 */
import { memo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { clock, fitWaveform, voiceDisplayFor, type ChatClient, type ChatMessage } from "../shared/client";
import { Icon } from "../../components/Icon";
import { getLanguage } from "../../lib/languages";
import { colors, fonts, radius, scriptLineHeight, space } from "../../theme";
import { cycleSpeed, pauseVoice, playVoice, seekVoice, useSpeed, useVoiceState } from "./player";

const BARS = 30;
const langName = (code?: string | null) => (code ? (getLanguage(code)?.name ?? code) : "");
const isLatin = (s: string) => !/[^\u0000-ɏ\s\p{P}\p{S}\p{N}]/u.test(s);

export const VoiceNote = memo(function VoiceNote({ m, me, myLang, chat }: { m: ChatMessage; me: string; myLang: string; chat: ChatClient | null }) {
  const mine = m.from === me;
  const shown = voiceDisplayFor(m, me, myLang);
  const [choice, setChoice] = useState<string | null>(null);
  const variant = choice && (choice === "original" || choice === shown.alternate || choice === shown.play) ? choice : shown.play;
  const [open, setOpen] = useState(false);
  const [originalText, setOriginalText] = useState(false);
  const [width, setWidth] = useState(1);

  const translated = variant !== "original";
  const meta = translated && shown.translatedAudio ? shown.translatedAudio : m.voice;
  const duration = meta?.durationMs ?? 0;
  const bars = fitWaveform(meta?.waveform ?? [], BARS);
  const key = `${m.key}|${variant}`;
  const p = useVoiceState(key);
  const speed = useSpeed();
  const playing = p?.status === "playing";
  const total = p?.durationMs || duration;
  const position = p ? p.positionMs : 0;
  const progress = total ? Math.min(1, position / total) : 0;
  const canPlay = Boolean(m.id && chat && !m.voice?.expired);

  function toggle(startAt?: number) {
    if (!canPlay || !m.id) return;
    if (playing && startAt === undefined) return pauseVoice();
    const id = m.id;
    void playVoice(key, () => chat!.fetchAudio(id, variant), duration, startAt ?? (p?.status === "paused" ? position : 0));
  }

  function seek(e: GestureResponderEvent) {
    const ms = Math.max(0, Math.min(1, e.nativeEvent.locationX / width)) * total;
    if (!seekVoice(key, ms)) toggle(ms);
  }

  const transcript = originalText && shown.altTranscript ? shown.altTranscript : shown.transcript;
  const onColor = mine ? colors.white : colors.onDark;
  const label = translated ? `Voice note, translated into ${langName(variant)}` : mine ? "Your voice note" : "Voice note";

  return (
    <View style={{ width: 252 }}>
      <View style={styles.player}>
        <Pressable
          onPress={() => toggle()}
          disabled={!canPlay}
          accessibilityRole="button"
          accessibilityLabel={playing ? `Pause ${label}` : `Play ${label}, ${clock(duration)}`}
          hitSlop={4}
          style={({ pressed }) => [styles.play, mine && styles.playMine, !canPlay && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.92 }] }]}
        >
          {p?.status === "loading" ? (
            <ActivityIndicator size="small" color={mine ? colors.accent : colors.forest} />
          ) : (
            <Icon name={playing ? "pause" : "play"} size={18} color={mine ? colors.accent : colors.forest} strokeWidth={2.25} />
          )}
        </Pressable>
        <Pressable
          style={styles.wave}
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width || 1)}
          onPress={canPlay ? seek : undefined}
          accessibilityRole="adjustable"
          accessibilityLabel={`${label} position`}
          accessibilityValue={{ min: 0, max: Math.round(total / 1000), now: Math.round(position / 1000), text: `${clock(position)} of ${clock(total)}` }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            const step = e.nativeEvent.actionName === "increment" ? 5000 : -5000;
            if (!seekVoice(key, Math.max(0, Math.min(total, position + step)))) toggle(Math.max(0, step));
          }}
        >
          {bars.map((v, i) => (
            <View
              key={i}
              style={[
                styles.bar,
                { height: `${Math.max(12, v)}%` },
                { backgroundColor: i / BARS < progress ? (mine ? colors.white : colors.live) : mine ? "rgba(255,255,255,0.42)" : colors.onDarkFaint },
              ]}
            />
          ))}
        </Pressable>
        <Text style={[styles.time, mine && { color: "rgba(255,255,255,0.82)" }]}>{clock(p && p.status !== "idle" ? position : duration)}</Text>
      </View>

      {(playing || p?.status === "paused") && (
        <Pressable onPress={cycleSpeed} accessibilityRole="button" accessibilityLabel={`Playback speed ${speed} times`} hitSlop={8} style={styles.speed}>
          <Text style={[styles.speedText, { color: onColor }]}>{speed}×</Text>
        </Pressable>
      )}
      {p?.status === "error" && <Text style={styles.error}>{p.error}</Text>}

      {(shown.alternate || (choice === "original" && shown.translatedAudio)) && (
        <View style={styles.tags}>
          <Icon name={translated ? "audio" : "mic"} size={12} color={mine ? colors.white : colors.live} />
          <Text style={[styles.tag, mine && { color: colors.white }]}>{translated ? `AI voice · ${langName(variant)}` : `Original · ${langName(m.lang)}`}</Text>
          <Pressable
            onPress={() => {
              pauseVoice();
              setChoice(translated ? "original" : shown.translatedAudio ? myLang : "original");
            }}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={[styles.switch, mine && { color: colors.white }]}>{translated ? "Play original" : "Play translation"}</Text>
          </Pressable>
        </View>
      )}

      {transcript ? (
        <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityHint="Shows the whole transcript">
          <Text
            numberOfLines={open ? undefined : 2}
            style={[
              styles.transcript,
              { color: onColor, lineHeight: isLatin(transcript) ? 21 : scriptLineHeight(15) },
              mine && { borderTopColor: "rgba(255,255,255,0.2)" },
            ]}
          >
            {transcript}
          </Text>
        </Pressable>
      ) : null}
      {transcript && open && shown.altTranscript ? (
        <Pressable onPress={() => setOriginalText((v) => !v)} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.switch, { marginTop: 4 }, mine && { color: colors.white }]}>
            {originalText ? "Show translation" : `Show original ${langName(m.lang)}`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  player: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 },
  play: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.live, alignItems: "center", justifyContent: "center" },
  playMine: { backgroundColor: colors.onDark },
  wave: { flex: 1, height: 32, flexDirection: "row", alignItems: "center", gap: 2 },
  bar: { flex: 1, maxWidth: 4, borderRadius: 2 },
  time: { minWidth: 34, textAlign: "right", color: colors.onDarkMuted, fontFamily: fonts.semibold, fontSize: 12, fontVariant: ["tabular-nums"] },
  speed: { alignSelf: "flex-end", marginTop: 4, height: 24, minWidth: 36, paddingHorizontal: space[2], borderRadius: radius.pill, backgroundColor: colors.glassLight, alignItems: "center", justifyContent: "center" },
  speedText: { fontFamily: fonts.bold, fontSize: 12 },
  error: { marginTop: 6, marginLeft: 50, color: colors.dangerOnDark, fontFamily: fonts.semibold, fontSize: 12 },
  tags: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 5, marginTop: 6, marginLeft: 50 },
  tag: { color: colors.onDarkMuted, fontFamily: fonts.semibold, fontSize: 12, marginRight: 5 },
  switch: { color: colors.live, fontFamily: fonts.bold, fontSize: 12 },
  transcript: { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.pineLine, fontFamily: fonts.medium, fontSize: 15 },
});
