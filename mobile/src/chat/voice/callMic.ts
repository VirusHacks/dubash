/**
 * Keeps voice notes out of the live call (same rule as the web app,
 * frontend/web/src/app/call/room/voice/callMic.ts): the call mic is paused
 * while a voice note records or plays, and comes back afterwards only if we
 * paused it. Muting never unpublishes or recreates the track.
 */
type LocalLike = { isMicrophoneEnabled: boolean; setMicrophoneEnabled(on: boolean): Promise<unknown> };

let holds = 0;
let pausedByUs = false;
let current: LocalLike | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function subscribeCallMic(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function callMicHeld(): boolean {
  return holds > 0 && pausedByUs;
}

export function holdCallMic(local: LocalLike): () => void {
  let released = false;
  holds += 1;
  if (holds === 1) {
    current = local;
    if (local.isMicrophoneEnabled) {
      pausedByUs = true;
      local.setMicrophoneEnabled(false).catch(() => {});
    }
  }
  emit();
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds === 0) {
      if (pausedByUs && current && !current.isMicrophoneEnabled) current.setMicrophoneEnabled(true).catch(() => {});
      pausedByUs = false;
      current = null;
    }
    emit();
  };
}
