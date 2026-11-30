import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { randomUUID } from "node:crypto";
import type { Call, Store, User } from "./store.ts";
import type { LiveKit } from "./livekit.ts";
import { normalizePhone } from "./phone.ts";
import { callEndedData, incomingCallData, type EndReason, type PushSender } from "./push.ts";

export interface Identity {
  uid: string;
  phone: string;
}

export interface Deps {
  db: Store;
  /** Firebase ID-token verifier; null when Firebase isn't configured. */
  verifyIdToken: ((token: string) => Promise<Identity | null>) | null;
  /** Accept X-Dev-Uid / X-Dev-Phone headers (local testing without Firebase). */
  devAuth: boolean;
  push: PushSender | null;
  livekit: LiveKit | null;
  ringTimeoutMs: number;
  /** Long-running servers end unanswered calls on a timer; Lambda can't keep
   *  timers, so it relies on the check when the call is next read. */
  useTimers?: boolean;
}

type Env = { Variables: { me: Identity } };

const MAX_HASHES = 2000;
const LANG_RE = /^[a-z]{2,3}$/;
const ROOM_RE = /^[\w-]{1,64}$/;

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

  // --- browser calls (frontend/web, static site) ------------------------------
  // Same contract as the Next.js /api/token route: anyone with a room link may join.
  app.get("/web-token", cors({ origin: "*", allowMethods: ["GET"] }), async (c) => {
    if (!deps.livekit) return fail(c, 503, "livekit not configured on the server");
    const room = c.req.query("room") ?? "";
    const identity = c.req.query("identity") ?? "";
    const name = (c.req.query("name") ?? "").trim().slice(0, 40) || identity;
    if (!ROOM_RE.test(room) || !ROOM_RE.test(identity)) return fail(c, 400, "room and identity are required");
    const token = await deps.livekit.mintToken({ room, identity, name, maxParticipants: 8 });
    return c.json({ token, serverUrl: deps.livekit.url });
  });

  // --- auth ---------------------------------------------------------------
  app.use("*", async (c, next) => {
    if (c.req.path === "/health" || c.req.path === "/web-token") return next();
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
  app.get("/me", async (c) => {
    const u = await db.getUser(c.get("me").uid);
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
    const phone = me.phone || typed || (await db.getUser(me.uid))?.phone;
    if (!phone) return fail(c, 400, "phone number required");
    const owner = await db.getUserByPhone(phone);
    if (owner && owner.uid !== me.uid) return fail(c, 409, "that number is already registered to another account");
    const u = await db.upsertUser({ uid: me.uid, phone, name, lang });
    return c.json({ uid: u.uid, phone: u.phone, name: u.name, lang: u.lang });
  });

  app.put("/me/push", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    if (typeof body.token !== "string" || !body.token) return fail(c, 400, "token required");
    if (!(await db.setPushToken(c.get("me").uid, body.token))) return fail(c, 404, "create your profile first");
    return c.json({ ok: true });
  });

  // --- contacts -------------------------------------------------------------
  app.post("/contacts/match", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const hashes: unknown = body.hashes;
    if (!Array.isArray(hashes) || hashes.length > MAX_HASHES || !hashes.every((h) => typeof h === "string")) {
      return fail(c, 400, `hashes must be an array of up to ${MAX_HASHES} strings`);
    }
    const matches = (await db.matchHashes(hashes as string[], c.get("me").uid)).map((u) => ({
      ...peerOf(u),
      hash: u.phoneHash,
    }));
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
    const callee = await db.getUser(call.calleeUid);
    if (callee?.pushToken && deps.push) {
      await deps.push.send(callee.pushToken, callEndedData(call.id, reason)).catch(() => {});
    }
  };

  /** Ringing past the timeout -> missed: drop the room and stop the callee's ring. */
  const expireIfStale = async (call: Call): Promise<Call> => {
    if (call.status !== "ringing" || Date.now() - call.createdMs < deps.ringTimeoutMs) return call;
    if (await db.setCallStatus(call.id, "missed", ["ringing"])) {
      clearRing(call.id);
      await closeRoom(call);
      await pushEnded(call, "unanswered");
    }
    return { ...call, status: "missed" };
  };

  /** The call, if the signed-in user is part of it (missed-call check applied). */
  const callFor = async (c: Context<Env>): Promise<Call | null> => {
    const call = await db.getCall(c.req.param("id") ?? "");
    const uid = c.get("me").uid;
    return call && (call.callerUid === uid || call.calleeUid === uid) ? expireIfStale(call) : null;
  };

  app.post("/calls", async (c) => {
    if (!deps.livekit) return fail(c, 503, "livekit not configured on the server");
    if (!deps.push) return fail(c, 503, "firebase not configured on the server");
    const body = await c.req.json().catch(() => ({}));
    const me = c.get("me");
    const caller = await db.getUser(me.uid);
    if (!caller) return fail(c, 400, "set up your profile first");
    if (body.calleeUid === me.uid) return fail(c, 400, "you can't call yourself");
    const callee = await db.getUser(String(body.calleeUid ?? ""));
    if (!callee) return fail(c, 404, "that person isn't on Dubash");
    if (!callee.pushToken) return fail(c, 409, "callee unreachable: their app hasn't registered for calls yet");

    const call = await db.createCall({ callerUid: caller.uid, calleeUid: callee.uid, video: Boolean(body.video) });
    try {
      await deps.push.send(callee.pushToken, incomingCallData(call, caller));
    } catch {
      await db.deleteCall(call.id);
      return fail(c, 502, "could not ring the callee");
    }

    if (deps.useTimers !== false) {
      const timer = setTimeout(async () => {
        ringTimers.delete(call.id);
        await expireIfStale({ ...call, createdMs: 0 });
      }, deps.ringTimeoutMs);
      timer.unref();
      ringTimers.set(call.id, timer);
    }

    const token = await deps.livekit.mintToken({ room: call.room, identity: caller.uid, name: caller.name, lang: caller.lang });
    return c.json({ callId: call.id, room: call.room, url: deps.livekit.url, token, peer: peerOf(callee), video: call.video });
  });

  // --- face-to-face (one phone between two people) ----------------------------
  // A private room with only this phone + the translator. The token tells the
  // translator the language of the person across the table (dubash.f2f_lang).
  app.post("/f2f", async (c) => {
    if (!deps.livekit) return fail(c, 503, "livekit not configured on the server");
    const body = await c.req.json().catch(() => ({}));
    const me = await db.getUser(c.get("me").uid);
    if (!me) return fail(c, 400, "set up your profile first");
    const otherLang = typeof body.otherLang === "string" ? body.otherLang : "";
    if (!LANG_RE.test(otherLang)) return fail(c, 400, "otherLang must be a language code like 'ta'");
    if (otherLang === me.lang) return fail(c, 400, "pick a language different from yours");
    const room = `f2f-${randomUUID()}`;
    const token = await deps.livekit.mintToken({
      room,
      identity: me.uid,
      name: me.name,
      lang: me.lang,
      attributes: { "dubash.f2f_lang": otherLang },
    });
    return c.json({ room, url: deps.livekit.url, token });
  });

  app.get("/calls/:id", async (c) => {
    const call = await callFor(c);
    return call ? c.json({ callId: call.id, status: call.status, video: call.video }) : fail(c, 404, "no such call");
  });

  app.post("/calls/:id/accept", async (c) => {
    if (!deps.livekit) return fail(c, 503, "livekit not configured on the server");
    const call = await callFor(c);
    if (!call) return fail(c, 404, "no such call");
    if (call.calleeUid !== c.get("me").uid) return fail(c, 403, "only the person being called can answer");
    if (!(await db.setCallStatus(call.id, "accepted", ["ringing"]))) return fail(c, 409, "call is no longer ringing");
    clearRing(call.id);
    const me = (await db.getUser(call.calleeUid))!;
    const caller = (await db.getUser(call.callerUid))!;
    const token = await deps.livekit.mintToken({ room: call.room, identity: me.uid, name: me.name, lang: me.lang });
    return c.json({ room: call.room, url: deps.livekit.url, token, peer: peerOf(caller), video: call.video });
  });

  app.post("/calls/:id/decline", async (c) => {
    const call = await callFor(c);
    if (!call) return fail(c, 404, "no such call");
    if (call.calleeUid !== c.get("me").uid) return fail(c, 403, "only the person being called can decline");
    if (await db.setCallStatus(call.id, "declined", ["ringing"])) {
      clearRing(call.id);
      await closeRoom(call);
    }
    return c.json({ ok: true });
  });

  app.post("/calls/:id/end", async (c) => {
    const call = await callFor(c);
    if (!call) return fail(c, 404, "no such call");
    const wasRinging = call.status === "ringing";
    if (await db.setCallStatus(call.id, "ended", ["ringing", "accepted"])) {
      clearRing(call.id);
      await closeRoom(call);
      if (wasRinging) await pushEnded(call, "remoteEnded");
    }
    return c.json({ ok: true });
  });

  return app;
}
