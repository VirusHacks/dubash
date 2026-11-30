import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { hashPhone } from "./phone.ts";
import type { Call, CallStatus, Store, User } from "./store.ts";

export type { Call, CallStatus, Store, User } from "./store.ts";

export type Db = Store;

/** SQLite store (Docker / local). node:sqlite is synchronous; the Store API is async. */
export function openDb(path: string): Store {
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
  // Added after the first release: ms timestamp for the missed-call check.
  const cols = db.prepare("PRAGMA table_info(calls)").all().map((c) => c.name);
  if (!cols.includes("created_ms")) db.exec("ALTER TABLE calls ADD COLUMN created_ms INTEGER NOT NULL DEFAULT 0");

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
          createdMs: Number(r.created_ms),
        }
      : null;

  return {
    async upsertUser(u: { uid: string; phone: string; name: string; lang: string }): Promise<User> {
      db.prepare(
        `INSERT INTO users (uid, phone, phone_hash, name, lang) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(uid) DO UPDATE SET phone = excluded.phone, phone_hash = excluded.phone_hash,
           name = excluded.name, lang = excluded.lang, updated_at = datetime('now')`,
      ).run(u.uid, u.phone, hashPhone(u.phone), u.name, u.lang);
      return (await this.getUser(u.uid))!;
    },

    async getUserByPhone(phone: string): Promise<User | null> {
      return toUser(db.prepare("SELECT * FROM users WHERE phone = ?").get(phone));
    },

    async getUser(uid: string): Promise<User | null> {
      return toUser(db.prepare("SELECT * FROM users WHERE uid = ?").get(uid));
    },

    async setPushToken(uid: string, token: string): Promise<boolean> {
      return db.prepare("UPDATE users SET push_token = ? WHERE uid = ?").run(token, uid).changes > 0;
    },

    async matchHashes(hashes: string[], excludeUid: string): Promise<User[]> {
      if (hashes.length === 0) return [];
      const placeholders = hashes.map(() => "?").join(",");
      return db
        .prepare(`SELECT * FROM users WHERE phone_hash IN (${placeholders}) AND uid != ? ORDER BY name`)
        .all(...hashes, excludeUid)
        .map((r) => toUser(r)!);
    },

    async createCall(c: { callerUid: string; calleeUid: string; video: boolean }): Promise<Call> {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO calls (id, caller_uid, callee_uid, room, video, status, created_ms) VALUES (?, ?, ?, ?, ?, 'ringing', ?)",
      ).run(id, c.callerUid, c.calleeUid, `call-${id}`, c.video ? 1 : 0, Date.now());
      return (await this.getCall(id))!;
    },

    async getCall(id: string): Promise<Call | null> {
      return toCall(db.prepare("SELECT * FROM calls WHERE id = ?").get(id));
    },

    /** Move a call to `status` only if it is currently in one of `from`. */
    async setCallStatus(id: string, status: CallStatus, from: CallStatus[]): Promise<boolean> {
      const placeholders = from.map(() => "?").join(",");
      return (
        db.prepare(`UPDATE calls SET status = ? WHERE id = ? AND status IN (${placeholders})`)
          .run(status, id, ...from).changes > 0
      );
    },

    async deleteCall(id: string): Promise<void> {
      db.prepare("DELETE FROM calls WHERE id = ?").run(id);
    },
  };
}
