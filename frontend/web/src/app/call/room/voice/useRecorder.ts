/**
 * Voice-note recorder for the browser (MediaRecorder + Web Audio).
 *
 * Records the person's own microphone only: a fresh getUserMedia capture with
 * echo cancellation, so call audio coming out of the speakers is cancelled and
 * nothing from the other participant is ever mixed in. The call's published
 * mic track is left alone (paused via callMic while recording).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { VOICE_MAX_BYTES, VOICE_MAX_MS, VOICE_MIN_MS, waveformFromSamples, type Recording } from "@/lib/chat/client";

export type RecorderStatus = "idle" | "starting" | "recording" | "preview" | "denied" | "unsupported" | "error";

const TYPES = ["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/ogg;codecs=opus"];

function pickType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

export function recordingSupported(): boolean {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
}

export function useRecorder({ onStart, onEnd }: { onStart?: () => void; onEnd?: () => void } = {}) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [preview, setPreview] = useState<Recording | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const ctx = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const levels = useRef<number[]>([]);
  const discardNext = useRef(false);
  const sendNext = useRef<((r: Recording) => void) | null>(null);
  const ended = useRef(true);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    analyser.current = null;
    ctx.current?.close().catch(() => {});
    ctx.current = null;
    if (!ended.current) {
      ended.current = true;
      onEnd?.();
    }
  }, [onEnd]);

  useEffect(() => release, [release]);

  const finish = useCallback(async () => {
    const type = recorder.current?.mimeType || pickType() || "audio/webm";
    const blob = new Blob(chunks.current, { type });
    chunks.current = [];
    recorder.current = null;
    const wallMs = performance.now() - startedAt.current;
    release();
    if (discardNext.current) {
      discardNext.current = false;
      setStatus("idle");
      return;
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Duration and waveform from the recorded audio itself.
    let durationMs = wallMs;
    let waveform = levels.current.length ? levels.current : Array(48).fill(0);
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const decoder = new AC();
      const audio = await decoder.decodeAudioData(bytes.slice().buffer);
      durationMs = audio.duration * 1000;
      waveform = waveformFromSamples(audio.getChannelData(0));
      decoder.close().catch(() => {});
    } catch {
      // Some browsers can't decode their own recording format; keep live levels.
    }
    if (durationMs < VOICE_MIN_MS) {
      setStatus("idle");
      setError("Hold on a little longer: that was too short to send.");
      return;
    }
    if (bytes.byteLength > VOICE_MAX_BYTES) {
      setStatus("idle");
      setError("That recording is too large to send.");
      return;
    }
    const rec: Recording = { bytes, mime: type, durationMs: Math.round(durationMs), waveform };
    const send = sendNext.current;
    sendNext.current = null;
    if (send) {
      setStatus("idle");
      send(rec);
    } else {
      setPreview(rec);
      setStatus("preview");
    }
  }, [release]);

  const start = useCallback(async () => {
    setError(null);
    if (!recordingSupported()) {
      setStatus("unsupported");
      return;
    }
    setStatus("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      stream.current = s;
      const type = pickType();
      const r = new MediaRecorder(s, type ? { mimeType: type, audioBitsPerSecond: 32_000 } : undefined);
      recorder.current = r;
      chunks.current = [];
      levels.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => void finish();
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const c = new AC();
      ctx.current = c;
      const a = c.createAnalyser();
      a.fftSize = 1024;
      c.createMediaStreamSource(s).connect(a);
      analyser.current = a;
      ended.current = false;
      onStart?.();
      r.start(250);
      startedAt.current = performance.now();
      setElapsed(0);
      setStatus("recording");
      timer.current = setInterval(() => {
        const ms = performance.now() - startedAt.current;
        setElapsed(ms);
        if (ms >= VOICE_MAX_MS && recorder.current?.state === "recording") recorder.current.stop();
      }, 200);
    } catch (err) {
      release();
      const name = (err as Error)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") setStatus("denied");
      else {
        setStatus("error");
        setError(name === "NotFoundError" ? "No microphone found." : "Couldn’t start recording.");
      }
    }
  }, [finish, onStart, release]);

  /** Current input level, 0-1, for the live waveform (read on animation frames, not state). */
  const level = useCallback((): number => {
    const a = analyser.current;
    if (!a) return 0;
    const buf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    const l = Math.min(1, Math.sqrt(rms) * 1.6);
    levels.current.push(Math.round(l * 100));
    return l;
  }, []);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  /** Stop and send straight away (no preview). */
  const stopAndSend = useCallback(
    (send: (r: Recording) => void) => {
      sendNext.current = send;
      stop();
    },
    [stop],
  );

  const cancel = useCallback(() => {
    if (recorder.current?.state === "recording") {
      discardNext.current = true;
      recorder.current.stop();
    } else release();
    chunks.current = [];
    setPreview(null);
    setStatus("idle");
  }, [release]);

  const clearPreview = useCallback(() => {
    setPreview(null);
    setStatus("idle");
  }, []);

  const dismiss = useCallback(() => {
    setError(null);
    setStatus("idle");
  }, []);

  return { status, elapsed, preview, error, start, stop, stopAndSend, cancel, clearPreview, dismiss, level };
}
