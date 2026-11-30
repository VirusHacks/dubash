/** The Android composer while recording and while previewing; matches the web RecorderBar. */
import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { clock, fitWaveform, VOICE_MAX_MS, type Recording } from "../shared/client";
import { Icon } from "../../components/Icon";
import { PressableScale } from "../../components/ui";
import { colors, fonts, space } from "../../theme";

export function RecordingBar({ elapsed, levels, onCancel, onStop, onSend }: { elapsed: number; levels: number[]; onCancel: () => void; onStop: () => void; onSend: () => void }) {
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const bars = [...Array(Math.max(0, 32 - levels.length)).fill(0), ...levels];
  const near = VOICE_MAX_MS - elapsed < 10_000;
  return (
    <View style={styles.wrap} accessibilityLabel="Recording a voice note">
      <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Discard recording" hitSlop={6} style={styles.side}>
        <Icon name="trash" size={20} color={colors.dangerOnDark} />
      </Pressable>
      <View style={styles.field}>
        <Animated.View style={[styles.dot, { opacity: pulse }]} />
        <Text style={[styles.time, near && { color: colors.warningOnDark }]}>{clock(elapsed)}</Text>
        <View style={styles.live}>
          {bars.map((l, i) => (
            <View key={i} style={[styles.liveBar, { height: Math.max(3, l * 26) }]} />
          ))}
        </View>
        <Pressable onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop and listen before sending" hitSlop={6} style={styles.stop}>
          <Icon name="stop" size={14} color={colors.onDark} strokeWidth={2.5} />
        </Pressable>
      </View>
      <PressableScale accessibilityRole="button" accessibilityLabel="Send voice note" onPress={onSend} scaleTo={0.9} style={styles.send}>
        <Icon name="sendUp" size={20} color={colors.forest} strokeWidth={2.25} />
      </PressableScale>
    </View>
  );
}

let previews = 0;
function previewFile(rec: Recording): File {
  const f = new File(Paths.cache, `voice-preview-${++previews}.m4a`);
  if (f.exists) f.delete();
  f.create();
  f.write(rec.bytes);
  return f;
}

export function PreviewBar({ rec, onDiscard, onSend }: { rec: Recording; onDiscard: () => void; onSend: () => void }) {
  const [file] = useState(() => previewFile(rec));
  const player = useAudioPlayer({ uri: file.uri }, { updateInterval: 100 });
  const s = useAudioPlayerStatus(player);
  useEffect(
    () => () => {
      try {
        if (file.exists) file.delete(); // previews never outlive the composer
      } catch {
        // ignore
      }
    },
    [file],
  );
  useEffect(() => {
    if (s.didJustFinish) player.seekTo(0).catch(() => {});
  }, [s.didJustFinish, player]);
  const bars = fitWaveform(rec.waveform, 28);
  const progress = s.duration ? s.currentTime / s.duration : 0;
  return (
    <View style={styles.wrap} accessibilityLabel="Voice note ready to send">
      <Pressable onPress={onDiscard} accessibilityRole="button" accessibilityLabel="Discard recording" hitSlop={6} style={styles.side}>
        <Icon name="trash" size={20} color={colors.dangerOnDark} />
      </Pressable>
      <View style={[styles.field, { paddingLeft: 6 }]}>
        <Pressable
          onPress={() => (s.playing ? player.pause() : player.play())}
          accessibilityRole="button"
          accessibilityLabel={s.playing ? "Pause preview" : "Play your recording"}
          style={styles.previewPlay}
        >
          <Icon name={s.playing ? "pause" : "play"} size={15} color={colors.forest} strokeWidth={2.25} />
        </Pressable>
        <View style={styles.live}>
          {bars.map((v, i) => (
            <View key={i} style={[styles.liveBar, { height: `${Math.max(12, v)}%`, backgroundColor: i / bars.length < progress ? colors.live : colors.onDarkFaint }]} />
          ))}
        </View>
        <Text style={styles.time}>{clock(s.playing || s.currentTime ? s.currentTime * 1000 : rec.durationMs)}</Text>
      </View>
      <PressableScale accessibilityRole="button" accessibilityLabel="Send voice note" onPress={onSend} scaleTo={0.9} style={styles.send}>
        <Icon name="sendUp" size={20} color={colors.forest} strokeWidth={2.25} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: space[2], paddingHorizontal: space[3], paddingTop: space[2], paddingBottom: space[3], borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.pineLine },
  side: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  field: { flex: 1, height: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: space[4], paddingRight: 6, borderRadius: 22, borderWidth: 1, borderColor: colors.pineLine, backgroundColor: colors.pine },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.danger },
  time: { minWidth: 34, color: colors.onDark, fontFamily: fonts.bold, fontSize: 14, fontVariant: ["tabular-nums"] },
  live: { flex: 1, height: 28, flexDirection: "row", alignItems: "center", gap: 2 },
  liveBar: { flex: 1, maxWidth: 3, borderRadius: 2, backgroundColor: colors.live },
  stop: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.pineRaised, alignItems: "center", justifyContent: "center" },
  previewPlay: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.live, alignItems: "center", justifyContent: "center" },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.live, alignItems: "center", justifyContent: "center" },
});
