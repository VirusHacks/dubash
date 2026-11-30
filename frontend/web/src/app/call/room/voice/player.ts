/**
 * One audio player for the whole chat: starting a voice note stops any other.
 * Bubbles subscribe with a selector, so only the note that is playing
 * re-renders as its playhead moves (about 10 times a second).
 */
import { useSyncExternalStore } from "react";
import type { AudioBlob } from "@/lib/chat/client";

export const SPEEDS = [1, 1.5, 2] as const;

interface PlayerState {
  key: string | null; // `${messageKey}|${variant}`
  status: "idle" | "loading" | "playing" | "paused" | "error";
  positionMs: number;
  durationMs: number;
  rate: (typeof SPEEDS)[number];
  error?: string;
}

let state: PlayerState = { key: null, status: "idle", positionMs: 0, durationMs: 0, rate: 1 };
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let url: string | null = null;
let raf = 0;
let lastEmit = 0;
let onActive: ((active: boolean) => void) | null = null;

function set(patch: Partial<PlayerState>) {
  const wasActive = state.status === "playing" || state.status === "loading";
  state = { ...state, ...patch };
  const active = state.status === "playing" || state.status === "loading";
  if (active !== wasActive) onActive?.(active);
  listeners.forEach((fn) => fn());
}

function el(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "auto";
  audio.addEventListener("ended", () => {
    cancelAnimationFrame(raf);
    set({ status: "paused", positionMs: 0 });
    if (audio) audio.currentTime = 0;
  });
  audio.addEventListener("pause", () => {
    cancelAnimationFrame(raf);
    if (state.status === "playing") set({ status: "paused", positionMs: (audio?.currentTime ?? 0) * 1000 });
  });
  audio.addEventListener("playing", () => {
    set({ status: "playing" });
    const tick = (t: number) => {
      if (!audio || audio.paused) return;
      if (t - lastEmit > 90) {
        lastEmit = t;
        set({ positionMs: audio.currentTime * 1000 });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  audio.addEventListener("loadedmetadata", () => {
    if (audio && Number.isFinite(audio.duration)) set({ durationMs: audio.duration * 1000 });
  });
  return audio;
}

/** Called with true when something starts playing and false when it stops. */
export function onPlaybackActive(fn: ((active: boolean) => void) | null) {
  onActive = fn;
}

export async function playVoice(key: string, load: () => Promise<AudioBlob>, durationHintMs: number, startAtMs = 0) {
  const a = el();
  if (state.key === key && state.status === "paused" && url) {
    a.playbackRate = state.rate;
    if (startAtMs) a.currentTime = startAtMs / 1000;
    await a.play().catch(() => set({ status: "error", error: "Tap to play" }));
    return;
  }
  a.pause();
  set({ key, status: "loading", positionMs: startAtMs, durationMs: durationHintMs, error: undefined });
  try {
    const blob = await load();
    if (state.key !== key) return; // another note was started meanwhile
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob([blob.bytes as BlobPart], { type: blob.mime }));
    a.src = url;
    a.playbackRate = state.rate;
    a.currentTime = startAtMs / 1000;
    await a.play();
  } catch (err) {
    if (state.key !== key) return;
    const blocked = (err as Error)?.name === "NotAllowedError";
    set({ status: "error", error: blocked ? "Tap to play" : "Couldn’t load this voice note" });
  }
}

export function pauseVoice() {
  audio?.pause();
}

export function stopVoice() {
  audio?.pause();
  if (state.status !== "idle") set({ key: null, status: "idle", positionMs: 0 });
}

export function seekVoice(key: string, ms: number) {
  if (state.key !== key || !audio) return false;
  audio.currentTime = Math.max(0, ms / 1000);
  set({ positionMs: ms });
  return true;
}

export function cycleSpeed() {
  const next = SPEEDS[(SPEEDS.indexOf(state.rate) + 1) % SPEEDS.length];
  if (audio) audio.playbackRate = next;
  set({ rate: next });
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** This note's slice of the player (null when another note owns it). */
export function useVoiceState(key: string): Omit<PlayerState, "key"> | null {
  return useSyncExternalStore(
    subscribe,
    () => (state.key === key ? state : null),
    () => null,
  );
}

export function useSpeed(): number {
  return useSyncExternalStore(subscribe, () => state.rate, () => 1);
}
