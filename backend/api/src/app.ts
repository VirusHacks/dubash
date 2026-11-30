import { Hono, type Context } from "hono";
import { randomUUID } from "node:crypto";
import type { Call, Db, User } from "./db.ts";
import type { LiveKit } from "./livekit.ts";
import { normalizePhone } from "./phone.ts";
import { callEndedData, incomingCallData, type EndReason, type PushSender } from "./push.ts";

export interface Identity {
  uid: string;
  phone: string;
}

export interface Deps {
  db: Db;
  /** Firebase ID-token verifier; null when Firebase isn't configured. */
  verifyIdToken: ((token: string) => Promise<Identity | null>) | null;
  /** Accept X-Dev-Uid / X-Dev-Phone headers (local testing without Firebase). */
  devAuth: boolean;
  push: PushSender | null;
  livekit: LiveKit | null;
  ringTimeoutMs: number;
}

type Env = { Variables: { me: Identity } };

const MAX_HASHES = 2000;
const LANG_RE = /^[a-z]{2,3}$/;

const peerOf = (u: User) => ({ uid: u.uid, name: u.name, lang: u.lang });

export function createApp(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const ringTimers = new Map<string, NodeJS.Timeout>();

  const fail = (c: Context, status: 400 | 401 | 403 | 404 | 409 | 502 | 503, error: string) =>
    c.json({ error }, status);

  app.get("/health", (c) =>
    c.json({ ok: true, firebase: deps.verifyIdToken !== null && deps.push !== null, livekit: deps.livekit !== null }),
  );

  // --- auth ---------------------------------------------------------------
  app.use("*", async (c, next) => {
    if (c.req.path === "/health") return next();
    const devUid = c.req.header("x-dev-uid");
    if (deps.devAuth && devUid) {
      c.set("me", { uid: devUid, phone: c.req.header("x-dev-phone") ?? "" });
      return next();
    }
    const bearer = c.req.header("authorization")?.replace(/^Bearer\s+/i, "");
    if (!bearer) return fail(c, 401, "sign in required");
    if (!deps.verifyIdToken) return fail(c, 503, "firebase not configured on the server");
    const me = await deps.verifyIdToken(bearer).catch(() => null);
    if (!me) return fail(c, 401, "invalid or expired sign-in");
    c.set("me", me);
    return next();
  });

  // --- profile --------------------------------------------------------------
  app.get("/me", (c) => {
    const u = db.getUser(c.get("me").uid);
    return u ? c.json({ uid: u.uid, phone: u.phone, name: u.name, lang: u.lang }) : fail(c, 404, "no profile yet");
  });

  app.put("/me", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const lang = typeof body.lang === "string" ? body.lang : "";
    if (!name || name.length > 60) return fail(c, 400, "name must be 1-60 characters");
    if (!LANG_RE.test(lang)) return fail(c, 400, "lang must be a language code like 'ta'");
    const me = c.get("me");
    // Phone sign-in: the verified number from the token wins. Google sign-in:
    // the number the user typed (unverified; used only for contact matching),
    // else the one already on their profile.
    const typed = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
    if (typeof body.phone === "string" && !typed) return fail(c, 400, "that doesn't look like a valid phone number");
    const phone = me.phone || typed || db.getUser(me.uid)?.phone;
    if (!phone) return fail(c, 400, "phone number required");
    const owner = db.getUserByPhone(phone);
    if (owner && owner.uid !== me.uid) return fail(c, 409, "that number is already registered to another account");
    const u = db.upsertUser({ uid: me.uid, phone, name, lang });
    return c.json({ uid: u.uid, phone: u.phone, name: u.name, lang: u.lang });
  });

  app.put("/me/push", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    if (typeof body.token !== "string" || !body.token) return fail(c, 400, "token required");
    if (!db.setPushToken(c.get("me").uid, body.token)) return fail(c, 404, "create your profile first");
    return c.json({ ok: true });
  });

  // --- contacts -------------------------------------------------------------
  app.post("/contacts/match", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const hashes: unknown = body.hashes;
    if (!Array.isArray(hashes) || hashes.length > MAX_HASHES || !hashes.every((h) => typeof h === "string")) {
      return fail(c, 400, `hashes must be an array of up to ${MAX_HASHES} strings`);
    }
    const matches = db
      .matchHashes(hashes as string[], c.get("me").uid)
      .map((u) => ({ ...peerOf(u), hash: u.phoneHash }));
    return c.json({ matches });
  });

  // --- calls ----------------------------------------------------------------
  const clearRing = (callId: string) => {
    const t = ringTimers.get(callId);
    if (t) clearTimeout(t);
    ringTimers.delete(callId);
  };

  const closeRoom = async (call: Call) => {
    await deps.livekit?.deleteRoom(call.room).catch(() => {}); // room may not exist yet
  };

  const pushEnded = async (call: Call, reason: EndReason) => {
    const callee = db.getUser(call.calleeUid);
    if (callee?.pushToken && deps.push) {
      await deps.push.send(callee.pushToken, callEndedData(call.id, reason)).catch(() => {});
    }
  };

  const callFor = (c: Context<Env>): Call | null => {
    const call = db.getCall(c.req.param("id") ?? "");
    const uid = c.get("me").uid;
    return call && (call.callerUid === uid || call.calleeUid === uid) ? call : null;
  };

  app.post("/calls", async (c) => {
    if (!deps.livekit) return fail(c, 503, "livekit not configured on the server");
    if (!deps.push) return fail(c, 503, "firebase not configured on the server");
    const body = await c.req.json().catch(() => ({}));
    const me = c.get("me");
    const caller = db.getUser(me.uid);
    if (!caller) return fail(c, 400, "set up your profile first");
    if (body.calleeUid === me.uid) return fail(c, 400, "you can't call yourself");
    const callee = db.getUser(String(body.calleeUid ?? ""));
    if (!callee) return fail(c, 404, "that person isn't on Dubash");
    if (!callee.pushToken) return fail(c, 409, "callee unreachable: their app hasn't registered for calls yet");

    const call = db.createCall({ callerUid: caller.uid, calleeUid: callee.uid, video: Boolean(body.video) });
    try {
      await deps.push.send(callee.pushToken, incomingCallData(call, caller));
    } catch {
      db.deleteCall(call.id);
      return fail(c, 502, "could not ring the callee");
    }

    const timer = setTimeout(async () => {
      ringTimers.delete(call.id);
      if (db.setCallStatus(call.id, "missed", ["ringing"])) {
        await closeRoom(call);
        await pushEnded(call, "unanswered");
      }
    }, deps.ringTimeoutMs);
    timer.unref();
    ringTimers.set(call.id, timer);

    const token = await deps.livekit.mintToken(call.room, caller.uid, caller.name, caller.lang);
    return c.json({ callId: call.id, room: call.room, url: deps.livekit.url, token, peer: peerOf(callee), video: call.video });
  });

  // --- face-to-face (one phone between two people) ----------------------------
  // A private room with only this phone + the translator. The token tells the
  // translator the language of the person across the table (dubash.f2f_lang).
  app.post("/f2f", async (c) => {
    if (!deps.livekit) return fail(c, 503, "livekit not configured on the server");
    const body = await c.req.json().catch(() => ({}));
    const me = db.getUser(c.get("me").uid);
    if (!me) return fail(c, 400, "set up your profile first");
    const otherLang = typeof body.otherLang === "string" ? body.otherLang : "";
    if (!LANG_RE.test(otherLang)) return fail(c, 400, "otherLang must be a language code like 'ta'");
    if (otherLang === me.lang) return fail(c, 400, "pick a language different from yours");
    const room = `f2f-${randomUUID()}`;
    const token = await deps.livekit.mintToken(room, me.uid, me.name, me.lang, { "dubash.f2f_lang": otherLang });
    return c.json({ room, url: deps.livekit.url, token });
  });

  app.get("/calls/:id", (c) => {
    const call = callFor(c);
    return call ? c.json({ callId: call.id, status: call.status, video: call.video }) : fail(c, 404, "no such call");
  });

  app.post("/calls/:id/accept", async (c) => {
    if (!deps.livekit) return fail(c, 503, "livekit not configured on the server");
    const call = callFor(c);
    if (!call) return fail(c, 404, "no such call");
    if (call.calleeUid !== c.get("me").uid) return fail(c, 403, "only the person being called can answer");
    if (!db.setCallStatus(call.id, "accepted", ["ringing"])) return fail(c, 409, "call is no longer ringing");
    clearRing(call.id);
    const me = db.getUser(call.calleeUid)!;
    const caller = db.getUser(call.callerUid)!;
    const token = await deps.livekit.mintToken(call.room, me.uid, me.name, me.lang);
    return c.json({ room: call.room, url: deps.livekit.url, token, peer: peerOf(caller), video: call.video });
  });

  app.post("/calls/:id/decline", async (c) => {
    const call = callFor(c);
    if (!call) return fail(c, 404, "no such call");
    if (call.calleeUid !== c.get("me").uid) return fail(c, 403, "only the person being called can decline");
    if (db.setCallStatus(call.id, "declined", ["ringing"])) {
      clearRing(call.id);
      await closeRoom(call);
    }
    return c.json({ ok: true });
  });

  app.post("/calls/:id/end", async (c) => {
    const call = callFor(c);
    if (!call) return fail(c, 404, "no such call");
    const wasRinging = call.status === "ringing";
    if (db.setCallStatus(call.id, "ended", ["ringing", "accepted"])) {
      clearRing(call.id);
      await closeRoom(call);
      if (wasRinging) await pushEnded(call, "remoteEnded");
    }
    return c.json({ ok: true });
  });

  return app;
}
