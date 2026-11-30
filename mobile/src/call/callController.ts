/**
 * Glue between the OS call UI (expo-callkit-telecom), backend/api and the call
 * screen. Lives outside React so a call answered from the lock screen while the
 * app was killed is handled before any screen mounts (installed from index.ts).
 *
 *   outgoing: startCall() -> POST /calls -> startOutgoingCall -> /call/[id]
 *             peer joins room -> markConnected() -> reportOutgoingCallConnected
 *   incoming: FCM push -> OS rings -> user answers -> POST accept -> /call/[id]
 *             user declines in OS UI -> POST decline (server deletes the room)
 *   ending:   hangUp() -> endCall -> CallEnded listener -> POST end
 *             server deleted room / peer left -> remoteEnded() -> reportCallEnded
 */
import * as Calls from "expo-callkit-telecom";
import { router } from "expo-router";
import { useSyncExternalStore } from "react";
import { api, type Peer } from "../lib/api";
import { waitForAuth } from "../lib/firebase";
import { addRecent, outcomeFor } from "../lib/recents";

export type CallPhase = "calling" | "connecting" | "connected" | "ended";

export interface ActiveCall {
  callId: string;
  /** OS call-session id from expo-callkit-telecom (null until the OS assigns one). */
  sessionId: string | null;
  role: "caller" | "callee";
  room: string;
  url: string;
  token: string;
  peer: Peer;
  video: boolean;
  phase: CallPhase;
  endedReason?: string;
  /** ms epoch when the other person joined (drives the call timer). */
  connectedAt?: number;
  /** ms epoch when the call ended. */
  endedAt?: number;
  /** End-of-call summary per language code, from the translator agent. */
  summary?: Record<string, string>;
}

let active: ActiveCall | null = null;
const subscribers = new Set<() => void>();

function set(next: ActiveCall | null) {
  active = next;
  for (const fn of subscribers) fn();
}

function patch(p: Partial<ActiveCall>) {
  if (active) set({ ...active, ...p });
}

/** Move the active call to "ended" once, and log it in Recents. */
function finish(reason: string) {
  if (!active || active.phase === "ended") return;
  const endedAt = Date.now();
  const direction = active.role === "caller" ? "out" : "in";
  addRecent({
    id: active.callId,
    peer: active.peer,
    video: active.video,
    direction,
    outcome: outcomeFor(Boolean(active.connectedAt), reason, direction),
    at: endedAt,
    durationMs: active.connectedAt ? endedAt - active.connectedAt : undefined,
  });
  patch({ phase: "ended", endedReason: reason, endedAt });
}

export function getActiveCall(): ActiveCall | null {
  return active;
}

export function useActiveCall(): ActiveCall | null {
  return useSyncExternalStore(
    (fn) => {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    () => active,
  );
}

/** Store the bilingual summary (arrives over RPC or the agent's broadcast). */
export function setSummary(summary: Record<string, string>) {
  if (active && Object.keys(summary).length > 0) patch({ summary });
}

/** Clear a finished call (call screen calls this when it closes). */
export function clearCall() {
  if (active?.phase === "ended") set(null);
}

function openCallScreen(callId: string) {
  try {
    router.push(`/call/${callId}`);
  } catch {
    // Navigator not mounted yet (cold start); the index gate redirects to the call.
  }
}

// --- outgoing ---------------------------------------------------------------

export async function startCall(peer: Peer, video: boolean): Promise<void> {
  if (active && active.phase !== "ended") throw new Error("You're already in a call");
  const call = await api.startCall(peer.uid, video);
  set({ ...call, sessionId: null, role: "caller", phase: "calling" });
  openCallScreen(call.callId);
  try {
    const sessionId = await Calls.startOutgoingCall(
      { id: peer.uid, displayName: peer.name },
      { hasVideo: video },
    );
    patch({ sessionId });
  } catch {
    // The OS call UI is a nicety for outgoing calls; the room call still works.
  }
}

/** Peer joined the room. */
export function markConnected() {
  if (!active || active.phase === "connected" || active.phase === "ended") return;
  patch({ phase: "connected", connectedAt: Date.now() });
  if (active.role === "caller" && active.sessionId) {
    Calls.reportOutgoingCallConnected(active.sessionId).catch(() => {});
  }
}

// --- ending ------------------------------------------------------------------

/** User pressed the red button in our call screen. */
export async function hangUp() {
  if (!active || active.phase === "ended") return;
  const { callId, sessionId } = active;
  finish("Call ended");
  api.end(callId).catch(() => {});
  if (sessionId) Calls.endCall(sessionId).catch(() => {});
}

const END_MESSAGES: Record<string, string> = {
  declined: "Call declined",
  missed: "No answer",
  ended: "Call ended",
};

/** Room dropped: ask the server why, so the caller sees "Call declined" / "No answer". */
export async function roomDisconnected() {
  if (!active || active.phase === "ended") return;
  let reason = "Call ended";
  if (active.role === "caller" && active.phase === "calling") {
    const status = await api.callStatus(active.callId).then((r) => r.status).catch(() => "ended");
    reason = END_MESSAGES[status] ?? reason;
  }
  remoteEnded(reason);
}

export function endMessage(status: string): string {
  return END_MESSAGES[status] ?? "Call ended";
}

/** The other side ended it (room deleted, peer left, declined, missed). */
export function remoteEnded(reason: string) {
  if (!active || active.phase === "ended") return;
  const { sessionId, role, phase } = active;
  finish(reason);
  if (sessionId) {
    const why = role === "caller" && phase === "calling" ? "unanswered" : "remoteEnded";
    Calls.reportCallEnded(sessionId, why).catch(() => {});
  }
}

// --- push registration ---------------------------------------------------------

let pushRegistered = false;

/** Ask the OS for an FCM token and send it to the server (idempotent). */
export function registerPushToken() {
  const upload = (token: string | undefined) => {
    if (token) api.setPushToken(token).catch(() => {});
  };
  if (!pushRegistered) {
    pushRegistered = true;
    Calls.registerVoIPPush();
    Calls.addVoIPPushTokenUpdatedListener((e) => upload(e.token));
  }
  upload(Calls.getVoIPPushToken()?.token);
}

// --- OS events -----------------------------------------------------------------

let installed = false;

export function installCallHandlers() {
  if (installed) return;
  installed = true;

  // User tapped Answer on the system incoming-call UI (possibly cold start).
  Calls.addCallAnsweredListener(async ({ id, requestId }) => {
    const session = await Calls.getActiveCallSession();
    const serverCallId = session?.incomingCallEvent?.serverCallId;
    if (!serverCallId) {
      await Calls.failIncomingCallConnected(id, requestId).catch(() => {});
      return;
    }
    try {
      await waitForAuth();
      const join = await api.accept(serverCallId);
      set({ ...join, callId: serverCallId, sessionId: id, role: "callee", phase: "connecting" });
      await Calls.fulfillIncomingCallConnected(requestId);
      openCallScreen(serverCallId);
    } catch {
      // Caller hung up meanwhile, or the server is unreachable.
      await Calls.failIncomingCallConnected(id, requestId).catch(() => {});
    }
  });

  // User ended a call from the system UI (declined while ringing, or hung up).
  Calls.addCallEndedListener(async ({ id, session }) => {
    if (active && active.sessionId === id) {
      if (active.phase !== "ended") {
        const { callId } = active;
        finish("Call ended");
        api.end(callId).catch(() => {});
      }
      return;
    }
    const ev = session.incomingCallEvent;
    const serverCallId = ev?.serverCallId;
    if (ev && serverCallId && session.status !== "connected") {
      addRecent({
        id: serverCallId,
        peer: { uid: ev.caller.id, name: ev.caller.displayName ?? "Unknown", lang: String(ev.metadata?.lang ?? "") },
        video: Boolean(ev.hasVideo),
        direction: "in",
        outcome: "declined",
        at: Date.now(),
      });
      await waitForAuth();
      api.decline(serverCallId).catch(() => {});
    }
  });
}
