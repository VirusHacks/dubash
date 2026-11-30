import React, { useSyncExternalStore } from "react";
import { Image, View } from "react-native";

const L = (globalThis.__lk ||= {});
Object.assign(L, { v: 0, subs: new Set(), handlers: {}, connection: "connected", mic: true, cam: false, peer: null, peerVideo: false, agent: true, summary: {}, peerImg: "", selfImg: "", ...L });
function emit() { L.v++; rebuild(); L.subs.forEach((f) => f()); }
L.set = (p) => { Object.assign(L, p); emit(); };
function useLk() { useSyncExternalStore((f) => { L.subs.add(f); return () => L.subs.delete(f); }, () => L.v); return L; }

function participant(identity, kind, name, attributes = {}) {
  return { identity, kind, name, attributes, isLocal: false, trackPublications: new Map(), audioTrackPublications: new Map(), videoTrackPublications: new Map(), getTrackPublication: () => undefined, getTrackPublications: () => [] };
}
const local = {
  isLocal: true, identity: "me", attributes: {}, trackPublications: new Map(), audioTrackPublications: new Map(),
  setAttributes: async (a) => { local.attributes = { ...local.attributes, ...a }; },
  setMicrophoneEnabled: async (v) => L.set({ mic: v }),
  setCameraEnabled: async (v) => L.set({ cam: v }),
  getTrackPublication: () => undefined,
  performRpc: async () => { await new Promise((r) => (L.rpcRelease = r)); return JSON.stringify(L.summary || {}); },
};
const room = {
  remoteParticipants: new Map(), localParticipant: local, state: "connected",
  on() { return room; }, off() { return room; }, once() { return room; },
  registerTextStreamHandler(t, h) { L.handlers[t] = h; }, unregisterTextStreamHandler(t) { delete L.handlers[t]; },
  disconnect() { setTimeout(() => L.onDisconnected && L.onDisconnected(), 0); },
};
function rebuild() {
  room.remoteParticipants = new Map();
  if (L.peer) room.remoteParticipants.set(L.peer.identity, (L._peerObj = participant(L.peer.identity, "standard", L.peer.name, { lang: L.peer.lang })));
  if (L.agent) room.remoteParticipants.set("agent-dubash", participant("agent-dubash", "agent", "Dubash"));
}
rebuild();
L.caption = async (lang, text, speaker = "peer") => {
  const h = L.handlers["lk.translation"];
  if (h) await h({ info: { id: "c" + Math.random(), attributes: { target_lang: lang, source_identity: speaker, final: "true" } }, readAll: async () => text });
};

export function registerGlobals() {}
export const AudioSession = { startAudioSession: async () => {}, stopAudioSession: async () => {}, selectAudioOutput: async () => {} };
export function LiveKitRoom({ children, onDisconnected }) { L.onDisconnected = onDisconnected; return React.createElement(View, { style: { flex: 1 } }, children); }
export const useRoomContext = () => room;
export const useConnectionState = () => useLk().connection;
export function useLocalParticipant() { const s = useLk(); return { localParticipant: local, isMicrophoneEnabled: s.mic, isCameraEnabled: s.cam }; }
export function useRemoteParticipants() { useLk(); return [...room.remoteParticipants.values()]; }
export function useTracks() {
  const s = useLk();
  const out = [];
  if (s.peer && s.peerVideo && L._peerObj) out.push({ participant: L._peerObj, publication: { isMuted: false }, source: "camera", __img: s.peerImg });
  if (s.cam) out.push({ participant: local, publication: { isMuted: false }, source: "camera", __img: s.selfImg });
  return out;
}
export const isTrackReference = (t) => !!(t && t.publication);
export function VideoTrack({ trackRef, style }) {
  return React.createElement(Image, { source: { uri: trackRef.__img }, style: [{ width: "100%", height: "100%" }, style], resizeMode: "cover" });
}
