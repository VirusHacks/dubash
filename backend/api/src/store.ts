/** Storage contract shared by SQLite (Docker / local) and DynamoDB (AWS Lambda). */

export type CallStatus = "ringing" | "accepted" | "declined" | "missed" | "ended";

export interface User {
  uid: string;
  phone: string;
  phoneHash: string;
  name: string;
  lang: string;
  pushToken: string | null;
}

export interface Call {
  id: string;
  callerUid: string;
  calleeUid: string;
  room: string;
  video: boolean;
  status: CallStatus;
  /** ms since epoch — drives the missed-call check when no timer can run (Lambda). */
  createdMs: number;
}

export interface Store {
  upsertUser(u: { uid: string; phone: string; name: string; lang: string }): Promise<User>;
  getUser(uid: string): Promise<User | null>;
  getUserByPhone(phone: string): Promise<User | null>;
  setPushToken(uid: string, token: string): Promise<boolean>;
  /** Users whose phone hash is in `hashes`, never `excludeUid`, sorted by name. */
  matchHashes(hashes: string[], excludeUid: string): Promise<User[]>;
  createCall(c: { callerUid: string; calleeUid: string; video: boolean }): Promise<Call>;
  getCall(id: string): Promise<Call | null>;
  /** Move a call to `status` only if it is currently in one of `from`. */
  setCallStatus(id: string, status: CallStatus, from: CallStatus[]): Promise<boolean>;
  deleteCall(id: string): Promise<void>;
}
