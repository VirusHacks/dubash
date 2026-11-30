/**
 * Voice-note recorder on Android (expo-audio, AAC in MP4).
 *
 * Records the phone's own microphone with the voice-communication source, so
 * Android's echo canceller removes call audio coming out of the speaker. The
 * call's published mic is paused meanwhile (callMic), never captured here.
 * The recording file is read into memory and deleted at once.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { requestRecordingPermissionsAsync, RecordingPresets, useAudioRecorder, type RecordingOptions } from "expo-audio";
import { File } from "expo-file-system";
import { fitWaveform, VOICE_MAX_BYTES, VOICE_MAX_MS, VOICE_MIN_MS, type Recording } from "../shared/client";

export type RecorderStatus = "idle" | "starting" | "recording" | "preview" | "denied" | "error";

const OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  sampleRate: 44100,
  bitRate: 48000,
  isMeteringEnabled: true,
  android: { ...RecordingPresets.HIGH_QUALITY.android, audioSource: "voice_communication" },
};

/** dBFS (-160..0) to a 0-1 loudness that reads well as bars. */
const toLevel = (db: number | undefined) => (db == null ? 0 : Math.max(0, Math.min(1, Math.pow(10, db / 40))));

export function useVoiceRecorder({ onStart, onEnd }: { onStart?: () => void; onEnd?: () => void } = {}) {
  const recorder = useAudioRecorder(OPTIONS);
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [preview, setPreview] = useState<(Recording & { uri?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const all = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const active = useRef(false);
  const stopRef = useRef<() => void>(() => {});

  const end = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (active.current) {
      active.current = false;
      onEnd?.();
    }
  }, [onEnd]);

  useEffect(
    () => () => {
      end();
      if (recorder.isRecording) recorder.stop().catch(() => {});
    },
    [end, recorder],
  );

  const finish = useCallback(
    async (discard: boolean): Promise<Recording | null> => {
      const ms = recorder.getStatus().durationMillis;
      end();
      await recorder.stop().catch(() => {});
      const uri = recorder.uri;
      if (!uri) return null;
      const file = new File(uri);
      try {
        if (discard) return null;
        const bytes = await file.bytes();
        if (ms < VOICE_MIN_MS) {
          setError("Hold on a little longer: that was too short to send.");
          return null;
        }
        if (bytes.byteLength > VOICE_MAX_BYTES) {
          setError("That recording is too large to send.");
          return null;
        }
        // Levels sampled from the recording itself; the server re-measures from the audio.
        return { bytes, mime: "audio/mp4", durationMs: Math.round(ms), waveform: fitWaveform(all.current.map((l) => Math.round(l * 100)), 48) };
      } finally {
        try {
          if (file.exists) file.delete(); // the bytes are in memory now; nothing stays on disk
        } catch {
          // ignore
        }
      }
    },
    [end, recorder],
  );

  const start = useCallback(async () => {
    setError(null);
    setStatus("starting");
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setStatus("denied");
        return;
      }
      await recorder.prepareToRecordAsync();
      active.current = true;
      onStart?.();
      recorder.record();
      all.current = [];
      setLevels([]);
      setElapsed(0);
      setStatus("recording");
      timer.current = setInterval(() => {
        const s = recorder.getStatus();
        const l = toLevel(s.metering);
        all.current.push(l);
        setElapsed(s.durationMillis);
        setLevels((prev) => [...prev.slice(-31), l]);
        if (s.durationMillis >= VOICE_MAX_MS) stopRef.current();
      }, 120);
    } catch {
      end();
      setStatus("error");
      setError("Couldn’t start recording.");
    }
  }, [recorder, onStart, end]);

  const stop = useCallback(async () => {
    const rec = await finish(false);
    if (rec) {
      setPreview(rec);
      setStatus("preview");
    } else setStatus("idle");
  }, [finish]);

  useEffect(() => {
    stopRef.current = () => void stop();
  }, [stop]);

  const stopAndSend = useCallback(
    async (send: (r: Recording) => void) => {
      const rec = await finish(false);
      setStatus("idle");
      if (rec) send(rec);
    },
    [finish],
  );

  const cancel = useCallback(async () => {
    if (status === "recording") await finish(true);
    setPreview(null);
    setStatus("idle");
  }, [finish, status]);

  const clearPreview = useCallback(() => {
    setPreview(null);
    setStatus("idle");
  }, []);

  const dismiss = useCallback(() => {
    setError(null);
    setStatus("idle");
  }, []);

  return { status, elapsed, levels, preview, error, start, stop, stopAndSend, cancel, clearPreview, dismiss };
}
