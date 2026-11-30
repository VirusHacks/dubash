export const ConnectionState = { Connected: "connected", Connecting: "connecting", Disconnected: "disconnected", Reconnecting: "reconnecting" };
export const ParticipantKind = { STANDARD: "standard", AGENT: "agent", INGRESS: "ingress", EGRESS: "egress", SIP: "sip" };
export const Track = { Source: { Camera: "camera", Microphone: "microphone", ScreenShare: "screen_share", Unknown: "unknown" }, Kind: { Audio: "audio", Video: "video" } };
export const RoomEvent = new Proxy({}, { get: (_t, k) => String(k) });
export default {};
