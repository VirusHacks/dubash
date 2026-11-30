/**
 * One voice-note player for the whole chat (expo-audio): starting a note stops
 * any other. Bubbles subscribe with a selector, so only the playing note
 * re-renders as its playhead moves. Downloaded audio is written to the app's
 * cache only while the call lasts and deleted by `clearVoiceFiles`.
 */
import { useSyncExternalStore } from "react";
import { createAudioPlayer, type AudioPlayer, type AudioStatus } from "expo-audio";
import { File, Paths } from "expo-file-system";
import type { AudioBlob } from "../shared/client";

export const SPEEDS = [1, 1.5, 2] as const;

interface PlayerState {
  key: string | null;
  status: "idle" | "loading" | "playing" | "paused" | "error";
  positionMs: number;
  durationMs: number;
  rate: (typeof SPEEDS)[number];
  error?: string;
}

let state: PlayerState = { key: null, status: "idle", positionMs: 0, durationMs: 0, rate: 1 };
const listeners = new Set<() => void>();
let player: AudioPlayer | null = null;
let sub: { remove(): void } | null = null;
let onActive: ((active: boolean) => void) | null = null;
const files = new Map<string, File>();

function set(patch: Partial<PlayerState>) {
  const was = state.status === "playing" || state.status === "loading";
  state = { ...state, ...patch };
  const now = state.status === "playing" || state.status === "loading";
  if (now !== was) onActive?.(now);
  listeners.forEach((fn) => fn());
}

export function onPlaybackActive(fn: ((active: boolean) => void) | null) {
  onActive = fn;
}

function fileFor(key: string, blob: AudioBlob): File {
  const known = files.get(key);
  if (known?.exists) return known;
  const ext = blob.mime.includes("mp4") || blob.mime.includes("m4a") ? "m4a" : blob.mime.includes("webm") ? "webm" : "mp3";
  const f = new File(Paths.cache, `voice-${key.replace(/[^A-Za-z0-9_-]/g, "_")}.${ext}`);
  if (f.exists) f.delete();
  f.create();
  f.write(blob.bytes);
  files.set(key, f);
  return f;
}

function release() {
  sub?.remove();
  sub = null;
  player?.remove();
  player = null;
}

function onStatus(s: AudioStatus) {
  if (s.didJustFinish) {
    set({ status: "paused", positionMs: 0 });
    player?.seekTo(0).catch(() => {});
    player?.pause();
    return;
  }
  const patch: Partial<PlayerState> = { positionMs: s.currentTime * 1000 };
  if (s.duration) patch.durationMs = s.duration * 1000;
  if (s.playing && state.status !== "playing") patch.status = "playing";
  set(patch);
}

export async function playVoice(key: string, load: () => Promise<AudioBlob>, durationHintMs: number, startAtMs = 0) {
  if (state.key === key && state.status === "paused" && player) {
    player.setPlaybackRate(state.rate);
    if (startAtMs) await player.seekTo(startAtMs / 1000).catch(() => {});
    player.play();
    set({ status: "playing" });
    return;
  }
  player?.pause();
  set({ key, status: "loading", positionMs: startAtMs, durationMs: durationHintMs, error: undefined });
  try {
    const blob = await load();
    if (state.key !== key) return;
    const file = fileFor(key, blob);
    release();
    player = createAudioPlayer({ uri: file.uri }, { updateInterval: 100 });
    sub = player.addListener("playbackStatusUpdate", onStatus);
    player.setPlaybackRate(state.rate);
    if (startAtMs) await player.seekTo(startAtMs / 1000).catch(() => {});
    player.play();
    set({ status: "playing" });
  } catch {
    if (state.key === key) set({ status: "error", error: "Couldn’t load this voice note" });
  }
}

export function pauseVoice() {
  player?.pause();
  if (state.status === "playing" || state.status === "loading") set({ status: "paused" });
}

export function stopVoice() {
  player?.pause();
  if (state.status !== "idle") set({ key: null, status: "idle", positionMs: 0 });
}

export function seekVoice(key: string, ms: number): boolean {
  if (state.key !== key || !player) return false;
  player.seekTo(Math.max(0, ms / 1000)).catch(() => {});
  set({ positionMs: ms });
  return true;
}

export function cycleSpeed() {
  const next = SPEEDS[(SPEEDS.indexOf(state.rate) + 1) % SPEEDS.length];
  player?.setPlaybackRate(next);
  set({ rate: next });
}

/** Call ends: stop, free the player and delete every downloaded recording. */
export function clearVoiceFiles() {
  stopVoice();
  release();
  for (const f of files.values()) {
    try {
      if (f.exists) f.delete();
    } catch {
      // already gone
    }
  }
  files.clear();
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useVoiceState(key: string): Omit<PlayerState, "key"> | null {
  return useSyncExternalStore(subscribe, () => (state.key === key ? state : null));
}

export function useSpeed(): number {
  return useSyncExternalStore(subscribe, () => state.rate);
}
