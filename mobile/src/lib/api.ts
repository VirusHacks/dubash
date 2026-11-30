import { getAuth, getIdToken } from "@react-native-firebase/auth";
import { isFirebaseConfigured } from "./firebase";

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface Peer {
  uid: string;
  name: string;
  lang: string;
}
export interface Profile extends Peer {
  phone: string;
}
export interface Match extends Peer {
  hash: string;
}
export interface CallJoin {
  room: string;
  url: string;
  token: string;
  peer: Peer;
  video: boolean;
}
export type CallStatus = "ringing" | "accepted" | "declined" | "missed" | "ended";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!API_URL) throw new ApiError(0, "API URL not set (EXPO_PUBLIC_API_URL in mobile/.env)");
  if (!isFirebaseConfigured()) throw new ApiError(0, "Firebase not configured in this build");
  const user = getAuth().currentUser;
  if (!user) throw new ApiError(401, "Please sign in again");
  const token = await getIdToken(user);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, `Can't reach the Dubash server at ${API_URL}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Server error ${res.status}`);
  return data as T;
}

export const api = {
  me: () => request<Profile>("GET", "/me"),
  saveProfile: (name: string, lang: string, phone?: string) =>
    request<Profile>("PUT", "/me", { name, lang, ...(phone ? { phone } : {}) }),
  setPushToken: (token: string) => request<{ ok: true }>("PUT", "/me/push", { token, type: "FCM" }),
  matchContacts: (hashes: string[]) => request<{ matches: Match[] }>("POST", "/contacts/match", { hashes }),
  startCall: (calleeUid: string, video: boolean) =>
    request<CallJoin & { callId: string }>("POST", "/calls", { calleeUid, video }),
  f2f: (otherLang: string) => request<{ room: string; url: string; token: string }>("POST", "/f2f", { otherLang }),
  callStatus: (callId: string) => request<{ status: CallStatus }>("GET", `/calls/${callId}`),
  accept: (callId: string) => request<CallJoin>("POST", `/calls/${callId}/accept`),
  decline: (callId: string) => request<{ ok: true }>("POST", `/calls/${callId}/decline`),
  end: (callId: string) => request<{ ok: true }>("POST", `/calls/${callId}/end`),
};
