/// <reference types="node" />
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ChatClient, displayFor, linkify, outgoingStatus, type RoomParticipantLike, type WireMessage } from "../src/chat/shared/client.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("web and mobile share the same chat client", () => {
  for (const f of ["client.ts", "useChat.ts"]) {
    assert.equal(read(`../src/chat/shared/${f}`), read(`../../frontend/web/src/lib/chat/${f}`), `${f} is stale: run node scripts/sync-tokens.mjs`);
  }
});

// --- a fake LiveKit room ------------------------------------------------------------

type Handler = (...a: never[]) => void;
function fakeRoom(opts: { agent?: boolean; rpc?: (method: string, payload: string) => Promise<string> } = {}) {
  const listeners: Record<string, Handler[]> = {};
  const people = new Map<string, { identity: string; kind: string }>();
  if (opts.agent !== false) people.set("agent", { identity: "agent", kind: "agent" });
  people.set("meena", { identity: "meena", kind: "human" });
  const calls: Array<{ method: string; payload: unknown }> = [];
  const data: string[] = [];
  let stream: ((r: { readAll(): Promise<string> }, p: { identity: string }) => void) | undefined;
  const room = {
    localParticipant: {
      identity: "aarav",
      async performRpc({ method, payload }: { method: string; payload: string }) {
        calls.push({ method, payload: JSON.parse(payload) });
        return opts.rpc ? opts.rpc(method, payload) : JSON.stringify({ id: `id-${calls.length}`, seq: calls.length, ts: 1 });
      },
      async publishData(d: Uint8Array, o: { topic?: string }) {
        data.push(`${o.topic}:${new TextDecoder().decode(d)}`);
      },
    },
    remoteParticipants: people,
    registerTextStreamHandler(_t: string, h: typeof stream) {
      stream = h;
    },
    unregisterTextStreamHandler() {
      stream = undefined;
    },
    on(e: string, f: Handler) {
      (listeners[e] ||= []).push(f);
    },
    off(e: string, f: Handler) {
      listeners[e] = (listeners[e] || []).filter((x) => x !== f);
    },
  };
  const emit = (e: string, ...args: unknown[]) => (listeners[e] || []).forEach((f) => (f as (...x: unknown[]) => void)(...args));
  const push = (event: unknown, from = "agent") => stream?.({ readAll: async () => JSON.stringify(event) }, { identity: from });
  return { room, calls, data, emit, push, people };
}

const isAgent = (p: RoomParticipantLike) => (p as { kind?: string }).kind === "agent";
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const newId = () => `client-${String(++n).padStart(6, "0")}`;

function wire(p: Partial<WireMessage>): WireMessage {
  return { id: "m1", clientId: "c1", from: "meena", to: ["aarav"], text: "வணக்கம்", lang: "ta", ts: 1, seq: 1, translations: {}, receipts: {}, ...p };
}

test("send shows the message at once, then the server ack replaces its state", async () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.send("  Hello\r\nthere  ");
  const [m] = chat.getSnapshot().messages;
  assert.equal(m.text, "Hello\nthere");
  assert.equal(outgoingStatus(m), "sending");
  await tick(5);
  const sent = chat.getSnapshot().messages[0];
  assert.equal(outgoingStatus(sent), "sent");
  assert.ok(sent.seq);
  assert.equal(f.calls.find((c) => c.method === "dubash.chat.send")?.payload && (f.calls.find((c) => c.method === "dubash.chat.send")!.payload as { text: string }).text, "Hello\nthere");
  chat.destroy();
});

test("transport errors retry with the same clientId; app errors don't", async () => {
  let fails = 1;
  const f = fakeRoom({
    rpc: async (method) => {
      if (method !== "dubash.chat.send") return "{}";
      if (fails-- > 0) throw Object.assign(new Error("timeout"), { code: 1502 });
      return JSON.stringify({ id: "s1", seq: 7, ts: 1 });
    },
  });
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.send("Hi");
  await tick(1000);
  const sends = f.calls.filter((c) => c.method === "dubash.chat.send").map((c) => (c.payload as { clientId: string }).clientId);
  assert.equal(sends.length, 2);
  assert.equal(sends[0], sends[1]);
  assert.equal(outgoingStatus(chat.getSnapshot().messages[0]), "sent");

  const g = fakeRoom({ rpc: async () => Promise.reject(Object.assign(new Error("slow down"), { code: 2429 })) });
  const chat2 = new ChatClient(g.room, { isAgent, newId });
  chat2.send("Hi");
  await tick(20);
  const m = chat2.getSnapshot().messages[0];
  assert.equal(m.local?.status, "failed");
  assert.match(m.local?.error ?? "", /too quickly/);
  assert.equal(g.calls.filter((c) => c.method === "dubash.chat.send").length, 1);
  chat.destroy();
  chat2.destroy();
});

test("the server echo of my own message merges into the local one (no duplicate)", async () => {
  const f = fakeRoom({ rpc: () => new Promise(() => {}) }); // ack never arrives
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.send("Hello");
  const key = chat.getSnapshot().messages[0].key;
  chat.apply({ type: "message", message: wire({ id: "srv", clientId: key, from: "aarav", text: "Hello", seq: 3 }) });
  chat.apply({ type: "message", message: wire({ id: "srv", clientId: key, from: "aarav", text: "Hello", seq: 3 }) });
  const msgs = chat.getSnapshot().messages;
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].key, key);
  assert.equal(outgoingStatus(msgs[0]), "sent");
  chat.destroy();
});

test("messages stay in server order whatever order events arrive in", () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.apply({ type: "message", message: wire({ id: "b", clientId: "cb", seq: 2, text: "second" }) });
  chat.apply({ type: "message", message: wire({ id: "a", clientId: "ca", seq: 1, text: "first" }) });
  chat.apply({ type: "translation", id: "b", lang: "en", translation: { status: "done", text: "second (en)" } });
  chat.apply({ type: "translation", id: "a", lang: "en", translation: { status: "done", text: "first (en)" } });
  assert.deepEqual(chat.getSnapshot().messages.map((m) => m.id), ["a", "b"]);
  chat.destroy();
});

test("incoming messages count as unread until the chat is open, then get real read receipts", async () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.apply({ type: "message", message: wire({}) });
  assert.equal(chat.getSnapshot().unread, 1);
  await tick(300);
  assert.deepEqual(f.calls.at(-1), { method: "dubash.chat.receipt", payload: { ids: ["m1"], status: "delivered" } });
  chat.setVisible(true);
  assert.equal(chat.getSnapshot().unread, 0);
  await tick(300);
  assert.deepEqual(f.calls.at(-1), { method: "dubash.chat.receipt", payload: { ids: ["m1"], status: "read" } });
  chat.destroy();
});

test("receipts on my messages come only from server events", () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.apply({ type: "message", message: wire({ id: "mine", clientId: "x", from: "aarav", seq: 1 }) });
  assert.equal(outgoingStatus(chat.getSnapshot().messages[0]), "sent");
  chat.apply({ type: "receipt", ids: ["mine"], by: "meena", status: "read" });
  chat.apply({ type: "receipt", ids: ["mine"], by: "meena", status: "delivered" });
  assert.equal(outgoingStatus(chat.getSnapshot().messages[0]), "read");
  chat.destroy();
});

test("events from anyone but the agent are ignored", async () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  f.push({ type: "message", message: wire({ id: "forged" }) }, "meena");
  await tick();
  assert.equal(chat.getSnapshot().messages.length, 0);
  f.push({ type: "message", message: wire({ id: "real" }) }, "agent");
  await tick();
  assert.equal(chat.getSnapshot().messages.length, 1);
  chat.destroy();
});

test("sends wait for the translator to join, then go", async () => {
  const f = fakeRoom({ agent: false });
  const chat = new ChatClient(f.room, { isAgent, newId });
  assert.equal(chat.getSnapshot().status, "waiting");
  chat.send("Early message");
  await tick(20);
  assert.equal(f.calls.length, 0);
  f.people.set("agent", { identity: "agent", kind: "agent" });
  f.emit("participantConnected");
  await tick(20);
  assert.equal(chat.getSnapshot().status, "ready");
  assert.ok(f.calls.some((c) => c.method === "dubash.chat.send"));
  assert.ok(f.calls.some((c) => c.method === "dubash.chat.sync"));
  chat.destroy();
});

test("typing pings are throttled and lossy", () => {
  const f = fakeRoom();
  let now = 0;
  const chat = new ChatClient(f.room, { isAgent, newId, now: () => now });
  chat.typing();
  chat.typing();
  now = 3000;
  chat.typing();
  assert.deepEqual(f.data, ["dubash.chat.typing:1", "dubash.chat.typing:1"]);
  f.emit("dataReceived", new TextEncoder().encode("1"), { identity: "meena" }, undefined, "dubash.chat.typing");
  assert.ok(chat.getSnapshot().typing.meena > now);
  chat.destroy();
});

test("what an incoming message shows", () => {
  const base = { key: "k", ...wire({}) };
  assert.equal(displayFor({ ...base, translations: { en: { status: "done", text: "Hello" } } }, "aarav", "en").primary, "Hello");
  assert.equal(displayFor({ ...base, translations: { en: { status: "pending" } } }, "aarav", "en").state, "translating");
  assert.equal(displayFor({ ...base, translations: { en: { status: "failed" } } }, "aarav", "en").state, "failed");
  // switched to Hindi after this arrived: offer to translate
  assert.equal(displayFor({ ...base, translations: { en: { status: "done", text: "Hello" } } }, "aarav", "hi").state, "available");
  // same language, or listening to original voices: original
  assert.equal(displayFor({ ...base, lang: "en", langDetected: true }, "aarav", "en").state, "original");
  assert.equal(displayFor(base, "aarav", "none").state, "original");
  // my own messages always show what I wrote
  assert.equal(displayFor({ ...base, from: "aarav" }, "aarav", "en").primary, "வணக்கம்");
});

test("links are split out for safe rendering; markup stays text", () => {
  assert.deepEqual(linkify("Pay <b>here</b>: https://upi.example/p?x=1."), [
    { text: "Pay <b>here</b>: " },
    { text: "https://upi.example/p?x=1", href: "https://upi.example/p?x=1" },
    { text: "." },
  ]);
  assert.deepEqual(linkify("javascript:alert(1)"), [{ text: "javascript:alert(1)" }]);
});

test("identity is read live: a client created before the room connects still knows its own messages", async () => {
  const f = fakeRoom();
  (f.room.localParticipant as { identity: string }).identity = ""; // web: client created before connect
  const chat = new ChatClient(f.room, { isAgent, newId });
  (f.room.localParticipant as { identity: string }).identity = "aarav";
  f.emit("connected");
  chat.send("Hello");
  await tick(5);
  const key = chat.getSnapshot().messages[0].key;
  chat.apply({ type: "message", message: wire({ id: "id-1", clientId: key, from: "aarav", text: "Hello", seq: 1 }) });
  const msgs = chat.getSnapshot().messages;
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].from, "aarav");
  assert.equal(chat.getSnapshot().unread, 0);
  chat.destroy();
});

test("a translator without chat fails at once with a clear reason (no retries)", async () => {
  const f = fakeRoom({ rpc: async () => Promise.reject(Object.assign(new Error("Method not supported"), { code: 1400 })) });
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.send("Hi");
  await tick(20);
  const m = chat.getSnapshot().messages[0];
  assert.equal(m.local?.status, "failed");
  assert.match(m.local?.error ?? "", /translator needs updating/);
  assert.equal(f.calls.filter((c) => c.method === "dubash.chat.send").length, 1);
  chat.destroy();
});
