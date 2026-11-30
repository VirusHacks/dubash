import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { hashPhone } from "./phone.ts";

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
  createdAt: string;
}

export type Db = ReturnType<typeof openDb>;

export function openDb(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      phone_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      lang TEXT NOT NULL,
      push_token TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS users_phone_hash ON users(phone_hash);
    CREATE TABLE IF NOT EXISTS calls (
      id TEXT PRIMARY KEY,
      caller_uid TEXT NOT NULL,
      callee_uid TEXT NOT NULL,
      room TEXT NOT NULL,
      video INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const toUser = (r: Record<string, unknown> | undefined): User | null =>
    r
      ? {
          uid: r.uid as string,
          phone: r.phone as string,
          phoneHash: r.phone_hash as string,
          name: r.name as string,
          lang: r.lang as string,
          pushToken: (r.push_token as string | null) ?? null,
        }
      : null;

  const toCall = (r: Record<string, unknown> | undefined): Call | null =>
    r
      ? {
          id: r.id as string,
          callerUid: r.caller_uid as string,
          calleeUid: r.callee_uid as string,
          room: r.room as string,
          video: r.video === 1,
          status: r.status as CallStatus,
          createdAt: r.created_at as string,
        }
      : null;

  return {
    upsertUser(u: { uid: string; phone: string; name: string; lang: string }): User {
      db.prepare(
        `INSERT INTO users (uid, phone, phone_hash, name, lang) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(uid) DO UPDATE SET phone = excluded.phone, phone_hash = excluded.phone_hash,
           name = excluded.name, lang = excluded.lang, updated_at = datetime('now')`,
      ).run(u.uid, u.phone, hashPhone(u.phone), u.name, u.lang);
      return this.getUser(u.uid)!;
    },

    getUserByPhone(phone: string): User | null {
      return toUser(db.prepare("SELECT * FROM users WHERE phone = ?").get(phone));
    },

    getUser(uid: string): User | null {
      return toUser(db.prepare("SELECT * FROM users WHERE uid = ?").get(uid));
    },

    setPushToken(uid: string, token: string): boolean {
      return db.prepare("UPDATE users SET push_token = ? WHERE uid = ?").run(token, uid).changes > 0;
    },

    matchHashes(hashes: string[], excludeUid: string): User[] {
      if (hashes.length === 0) return [];
      const placeholders = hashes.map(() => "?").join(",");
      return db
        .prepare(`SELECT * FROM users WHERE phone_hash IN (${placeholders}) AND uid != ? ORDER BY name`)
        .all(...hashes, excludeUid)
        .map((r) => toUser(r)!);
    },

    createCall(c: { callerUid: string; calleeUid: string; video: boolean }): Call {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO calls (id, caller_uid, callee_uid, room, video, status) VALUES (?, ?, ?, ?, ?, 'ringing')",
      ).run(id, c.callerUid, c.calleeUid, `call-${id}`, c.video ? 1 : 0);
      return this.getCall(id)!;
    },

    getCall(id: string): Call | null {
      return toCall(db.prepare("SELECT * FROM calls WHERE id = ?").get(id));
    },

    /** Move a call to `status` only if it is currently in one of `from`. */
    setCallStatus(id: string, status: CallStatus, from: CallStatus[]): boolean {
      const placeholders = from.map(() => "?").join(",");
      return (
        db.prepare(`UPDATE calls SET status = ? WHERE id = ? AND status IN (${placeholders})`)
          .run(status, id, ...from).changes > 0
      );
    },

    deleteCall(id: string): void {
      db.prepare("DELETE FROM calls WHERE id = ?").run(id);
    },
  };
}
