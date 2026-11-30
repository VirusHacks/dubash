import { randomUUID } from "node:crypto";
import type { Call, User } from "./db.ts";

/** Sends one FCM data message. Implemented with firebase-admin in server.ts. */
export interface PushSender {
  send(token: string, data: Record<string, string>): Promise<void>;
}

/** expo-callkit-telecom Android wire format: data.messageType + JSON payload under that key. */
export function incomingCallData(call: Call, caller: User): Record<string, string> {
  const event = {
    eventId: randomUUID(),
    serverCallId: call.id,
    hasVideo: call.video,
    startedAt: new Date().toISOString(),
    caller: { id: caller.uid, displayName: caller.name, phoneNumber: caller.phone },
    metadata: { lang: caller.lang, room: call.room },
  };
  return { messageType: "incomingCall", incomingCall: JSON.stringify(event) };
}

export type EndReason = "remoteEnded" | "unanswered";

export function callEndedData(callId: string, reason: EndReason): Record<string, string> {
  return {
    messageType: "callEnded",
    callEnded: JSON.stringify({ eventId: randomUUID(), serverCallId: callId, reason }),
  };
}
