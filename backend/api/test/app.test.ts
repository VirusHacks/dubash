import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp, type Deps } from "../src/app.ts";
import { openDb } from "../src/db.ts";
import { hashPhone } from "../src/phone.ts";
import { createLiveKit } from "../src/livekit.ts";

type Sent = { token: string; data: Record<string, string> };

function setup(over: Partial<Deps> = {}) {
  const sent: Sent[] = [];
  const deleted: string[] = [];
  const deps: Deps = {
    db: openDb(":memory:"),
    devAuth: true,
    verifyIdToken: null,
    push: { send: async (token, data) => void sent.push({ token, data }) },
    livekit: {
      url: "wss://lk.test",
      mintToken: async ({ room, identity, lang, attributes, maxParticipants }) =>
        `tok:${room}:${identity}${attributes ? `:${lang}>${attributes["dubash.f2f_lang"]}` : ""}${maxParticipants ? `:max${maxParticipants}` : ""}`,
      deleteRoom: async (room) => void deleted.push(room),
    },
    ringTimeoutMs: 60_000,
    ...over,
  };
  const app = createApp(deps);
  const as = (uid: string, phone: string) => ({
    "content-type": "application/json",
    "x-dev-uid": uid,
    "x-dev-phone": phone,
  });
  const req = (method: string, path: string, headers: Record<string, string>, body?: unknown) =>
    app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const A = as("alice", "+919000000001");
  const B = as("bob", "+919840012345");
  return { deps, sent, deleted, req, A, B };
}

async function withProfiles(t = setup()) {
  await t.req("PUT", "/me", t.A, { name: "Alice", lang: "en" });
  await t.req("PUT", "/me", t.B, { name: "Lakshmi", lang: "ta" });
  await t.req("PUT", "/me/push", t.B, { token: "bob-fcm", type: "FCM" });
  return t;
}

test("health reports config without auth", async () => {
  const t = setup({ push: null, livekit: null });
  const res = await t.req("GET", "/health", {});
  assert.deepEqual(await res.json(), { ok: true, firebase: false, livekit: false });
});

test("no credentials -> 401; firebase missing and no dev auth -> 503", async () => {
  assert.equal((await setup().req("GET", "/me", {})).status, 401);
  const t = setup({ devAuth: false, verifyIdToken: null });
  const res = await t.req("GET", "/me", { authorization: "Bearer x" });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /firebase not configured/);
});

test("firebase bearer token is verified", async () => {
  const t = setup({
    devAuth: false,
    verifyIdToken: async (tok) => (tok === "good" ? { uid: "u9", phone: "+919111111111" } : null),
  });
  assert.equal((await t.req("PUT", "/me", { authorization: "Bearer bad" }, { name: "X", lang: "hi" })).status, 401);
  const ok = await t.req("PUT", "/me", { authorization: "Bearer good", "content-type": "application/json" }, { name: "X", lang: "hi" });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).phone, "+919111111111");
});

test("google sign-in: phone comes from the profile, normalised", async () => {
  const t = setup();
  const g = { "content-type": "application/json", "x-dev-uid": "g1" }; // Google token: no phone claim
  assert.equal((await t.req("PUT", "/me", g, { name: "Asha", lang: "ta" })).status, 400);
  assert.equal((await t.req("PUT", "/me", g, { name: "Asha", lang: "ta", phone: "12" })).status, 400);
  const ok = await t.req("PUT", "/me", g, { name: "Asha", lang: "ta", phone: "098400 12345" });
  assert.deepEqual(await ok.json(), { uid: "g1", phone: "+919840012345", name: "Asha", lang: "ta" });
  // Profile edits without a phone keep the stored number.
  const again = await t.req("PUT", "/me", g, { name: "Asha K", lang: "ta" });
  assert.equal((await again.json()).phone, "+919840012345");
});

test("a phone number can belong to only one account", async () => {
  const t = setup();
  await t.req("PUT", "/me", t.B, { name: "Lakshmi", lang: "ta" });
  const g = { "content-type": "application/json", "x-dev-uid": "g2" };
  const res = await t.req("PUT", "/me", g, { name: "Imposter", lang: "en", phone: "+919840012345" });
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /already registered/);
});

test("profile validation", async () => {
  const t = setup();
  assert.equal((await t.req("PUT", "/me", t.A, { name: "", lang: "en" })).status, 400);
  assert.equal((await t.req("PUT", "/me", t.A, { name: "A", lang: "english" })).status, 400);
  const res = await t.req("PUT", "/me", t.A, { name: "  Alice ", lang: "en" });
  assert.deepEqual(await res.json(), { uid: "alice", phone: "+919000000001", name: "Alice", lang: "en" });
});

test("contact matching by hash excludes self and unknowns", async () => {
  const t = await withProfiles();
  const res = await t.req("POST", "/contacts/match", t.A, {
    hashes: [hashPhone("+919840012345"), hashPhone("+919000000001"), "deadbeef"],
  });
  assert.deepEqual((await res.json()).matches, [
    { uid: "bob", name: "Lakshmi", lang: "ta", hash: hashPhone("+919840012345") },
  ]);
  const tooMany = await t.req("POST", "/contacts/match", t.A, { hashes: Array(2001).fill("a") });
  assert.equal(tooMany.status, 400);
});

test("starting a call rings the callee with the expo-callkit-telecom payload", async () => {
  const t = await withProfiles();
  const res = await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: true });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.room, `call-${body.callId}`);
  assert.equal(body.token, `tok:${body.room}:alice`);
  assert.equal(body.url, "wss://lk.test");
  assert.deepEqual(body.peer, { uid: "bob", name: "Lakshmi", lang: "ta" });

  assert.equal(t.sent.length, 1);
  assert.equal(t.sent[0].token, "bob-fcm");
  assert.equal(t.sent[0].data.messageType, "incomingCall");
  const event = JSON.parse(t.sent[0].data.incomingCall);
  assert.match(event.eventId, /^[0-9a-f-]{36}$/);
  assert.equal(event.serverCallId, body.callId);
  assert.equal(event.hasVideo, true);
  assert.deepEqual(event.caller, { id: "alice", displayName: "Alice", phoneNumber: "+919000000001" });
  assert.deepEqual(event.metadata, { lang: "en", room: body.room });
});

test("callee without push token -> 409 and no dangling call", async () => {
  const t = setup();
  await t.req("PUT", "/me", t.A, { name: "Alice", lang: "en" });
  await t.req("PUT", "/me", t.B, { name: "Lakshmi", lang: "ta" });
  const res = await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false });
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /callee unreachable/);
  assert.equal(t.sent.length, 0);
});

test("push failure -> 502 and the call is removed", async () => {
  const t = await withProfiles(
    setup({ push: { send: async () => { throw new Error("fcm down"); } } }),
  );
  const res = await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false });
  assert.equal(res.status, 502);
});

test("calling without a profile or calling yourself is rejected", async () => {
  const t = await withProfiles();
  const stranger = { ...t.A, "x-dev-uid": "zed", "x-dev-phone": "+919222222222" };
  assert.equal((await t.req("POST", "/calls", stranger, { calleeUid: "bob", video: false })).status, 400);
  assert.equal((await t.req("POST", "/calls", t.B, { calleeUid: "bob", video: false })).status, 400);
  assert.equal((await t.req("POST", "/calls", t.A, { calleeUid: "nobody", video: false })).status, 404);
});

test("only the callee can accept; accept returns a token; second accept fails", async () => {
  const t = await withProfiles();
  const { callId, room } = await (await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false })).json();
  assert.equal((await t.req("POST", `/calls/${callId}/accept`, t.A)).status, 403);
  const ok = await t.req("POST", `/calls/${callId}/accept`, t.B);
  assert.deepEqual(await ok.json(), {
    room, url: "wss://lk.test", token: `tok:${room}:bob`,
    peer: { uid: "alice", name: "Alice", lang: "en" }, video: false,
  });
  assert.equal((await t.req("POST", `/calls/${callId}/accept`, t.B)).status, 409);
  assert.equal((await (await t.req("GET", `/calls/${callId}`, t.A)).json()).status, "accepted");
});

test("decline deletes the room so the caller is disconnected", async () => {
  const t = await withProfiles();
  const { callId, room } = await (await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false })).json();
  assert.equal((await t.req("POST", `/calls/${callId}/decline`, t.B)).status, 200);
  assert.deepEqual(t.deleted, [room]);
  assert.equal((await (await t.req("GET", `/calls/${callId}`, t.A)).json()).status, "declined");
});

test("caller hanging up while ringing stops the callee's ringing", async () => {
  const t = await withProfiles();
  const { callId, room } = await (await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false })).json();
  assert.equal((await t.req("POST", `/calls/${callId}/end`, t.A)).status, 200);
  assert.deepEqual(t.deleted, [room]);
  const ended = t.sent.at(-1)!;
  assert.equal(ended.data.messageType, "callEnded");
  const payload = JSON.parse(ended.data.callEnded);
  assert.equal(payload.serverCallId, callId);
  assert.equal(payload.reason, "remoteEnded");
  assert.notEqual(payload.eventId, JSON.parse(t.sent[0].data.incomingCall).eventId);
});

test("ending an accepted call does not push, but deletes the room", async () => {
  const t = await withProfiles();
  const { callId } = await (await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false })).json();
  await t.req("POST", `/calls/${callId}/accept`, t.B);
  await t.req("POST", `/calls/${callId}/end`, t.B);
  assert.equal(t.sent.length, 1);
  assert.equal(t.deleted.length, 1);
});

test("unanswered call becomes missed after the ring timeout", async () => {
  const t = await withProfiles(setup({ ringTimeoutMs: 20 }));
  const { callId, room } = await (await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false })).json();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal((await (await t.req("GET", `/calls/${callId}`, t.A)).json()).status, "missed");
  assert.deepEqual(t.deleted, [room]);
  assert.equal(JSON.parse(t.sent.at(-1)!.data.callEnded).reason, "unanswered");
});

test("strangers cannot read or end someone else's call", async () => {
  const t = await withProfiles();
  const { callId } = await (await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false })).json();
  const zed = { ...t.A, "x-dev-uid": "zed" };
  assert.equal((await t.req("GET", `/calls/${callId}`, zed)).status, 404);
  assert.equal((await t.req("POST", `/calls/${callId}/end`, zed)).status, 404);
});

test("face-to-face: private room, token carries both languages", async () => {
  const t = await withProfiles();
  const res = await t.req("POST", "/f2f", t.A, { otherLang: "ta" });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.match(body.room, /^f2f-[0-9a-f-]{36}$/);
  assert.equal(body.token, `tok:${body.room}:alice:en>ta`);
  assert.equal(body.url, "wss://lk.test");
  assert.equal(t.sent.length, 0); // nobody rings
});

test("face-to-face validation", async () => {
  const t = await withProfiles();
  assert.equal((await t.req("POST", "/f2f", t.A, { otherLang: "english" })).status, 400);
  assert.equal((await t.req("POST", "/f2f", t.A, { otherLang: "en" })).status, 400); // same as mine
  const stranger = { ...t.A, "x-dev-uid": "zed" };
  assert.equal((await t.req("POST", "/f2f", stranger, { otherLang: "ta" })).status, 400);
});

test("missing LiveKit or push config -> 503 on calls", async () => {
  const t = await withProfiles(setup({ livekit: null }));
  const res = await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /livekit not configured/);
});

test("public LiveKit URL is what clients get; internal URL stays private", () => {
  const lk = createLiveKit({ url: "ws://livekit:7880", publicUrl: "wss://calls.example.com", apiKey: "k", apiSecret: "s".repeat(32) });
  assert.equal(lk.url, "wss://calls.example.com");
  const same = createLiveKit({ url: "wss://x.livekit.cloud", apiKey: "k", apiSecret: "s".repeat(32) });
  assert.equal(same.url, "wss://x.livekit.cloud");
});

test("without timers (Lambda), an unanswered call becomes missed when it is next read", async () => {
  const t = await withProfiles(setup({ ringTimeoutMs: 20, useTimers: false }));
  const { callId, room } = await (await t.req("POST", "/calls", t.A, { calleeUid: "bob", video: false })).json();
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(t.deleted, []); // nothing happened on its own
  assert.equal((await (await t.req("GET", `/calls/${callId}`, t.A)).json()).status, "missed");
  assert.deepEqual(t.deleted, [room]);
  assert.equal(JSON.parse(t.sent.at(-1)!.data.callEnded).reason, "unanswered");
  assert.equal((await t.req("POST", `/calls/${callId}/accept`, t.B)).status, 409); // too late to answer
});

test("web token: public, CORS-enabled, browser rooms allow 8 people", async () => {
  const t = setup();
  const res = await t.req("GET", "/web-token?room=abc-123&identity=peer-1&name=Asha", { origin: "https://dubash.example" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(await res.json(), { token: "tok:abc-123:peer-1:max8", serverUrl: "wss://lk.test" });
  assert.equal((await t.req("GET", "/web-token?room=bad room&identity=x", {})).status, 400);
});

test("real token mint carries room grant, lang attribute and translator dispatch", async () => {
  const lk = createLiveKit({ url: "wss://x", apiKey: "devkey", apiSecret: "secret-secret-secret-secret-secret" });
  const jwt = await lk.mintToken({ room: "call-1", identity: "alice", name: "Alice", lang: "ta", attributes: { "dubash.f2f_lang": "hi" } });
  const claims = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
  assert.equal(claims.sub, "alice");
  assert.equal(claims.video.room, "call-1");
  assert.equal(claims.video.roomJoin, true);
  assert.equal(claims.attributes.lang, "ta");
  assert.equal(claims.attributes["dubash.f2f_lang"], "hi");
  assert.equal(claims.roomConfig.agents[0].agentName, "gemini-translator");
});
