/**
 * Keeps voice notes out of the live call.
 *
 * While someone records a voice note, or plays one, their call microphone is
 * paused: the other person shouldn't hear the note live as well, and a note
 * playing through a laptop speaker must not be picked up and translated again
 * by the live pipeline. The mic comes back afterwards only if we were the ones
 * who paused it. Muting the publication never unpublishes or recreates the
 * track, so the media session is untouched.
 */
import type { Room } from "livekit-client";

let holds = 0;
let pausedByUs = false;
let current: Room | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function subscribeCallMic(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** True while a voice note holds the call mic paused. */
export function callMicHeld(): boolean {
  return holds > 0 && pausedByUs;
}

/** Pause the call mic until the returned release function is called. */
export function holdCallMic(room: Room): () => void {
  let released = false;
  holds += 1;
  if (holds === 1) {
    current = room;
    if (room.localParticipant.isMicrophoneEnabled) {
      pausedByUs = true;
      room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
    }
  }
  emit();
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds === 0) {
      // Someone who unmuted by hand in the meantime keeps their choice.
      if (pausedByUs && current && !current.localParticipant.isMicrophoneEnabled) {
        current.localParticipant.setMicrophoneEnabled(true).catch(() => {});
      }
      pausedByUs = false;
      current = null;
    }
    emit();
  };
}
