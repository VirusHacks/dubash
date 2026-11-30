/// <reference types="node" />
// Voice notes in the shared chat client (web + Android): upload, send, fetch, display.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ChatClient,
  clock,
  fitWaveform,
  outgoingStatus,
  voiceDisplayFor,
  waveformFromSamples,
  type ChatMessage,
  type RoomParticipantLike,
  type WireMessage,
} from "../src/chat/shared/client.ts";

type Handler = (...a: never[]) => void;
type ByteHandler = (r: { info: { attributes?: Record<string, string>; mimeType?: string }; readAll(): Promise<Uint8Array[]> }, p: { identity: string }) => void;

function fakeRoom(opts: { rpc?: (method: string, body: Record<string, unknown>) => Promise<string>; failWrites?: number; noBytes?: boolean } = {}) {
  const listeners: Record<string, Handler[]> = {};
  const people = new Map<string, { identity: string; kind: string }>([
    ["agent", { identity: "agent", kind: "agent" }],
    ["meena", { identity: "meena", kind: "human" }],
  ]);
  const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
  const uploads: Array<{ attrs: Record<string, string>; to: string[]; mime: string; bytes: number[] }> = [];
  let failWrites = opts.failWrites ?? 0;
  let text: ((r: { readAll(): Promise<string> }, p: { identity: string }) => void) | undefined;
  let bytes: ByteHandler | undefined;
  const lp = {
    identity: "aarav",
    async performRpc({ method, payload }: { method: string; payload: string }) {
      const body = JSON.parse(payload);
      calls.push({ method, body });
      if (opts.rpc) return opts.rpc(method, body);
      return JSON.stringify({ id: `id-${calls.length}`, seq: calls.length, ts: 1 });
    },
    async publishData() {},
    async streamBytes(o: { attributes?: Record<string, string>; destinationIdentities?: string[]; mimeType?: string }) {
      const got: number[] = [];
      return {
        async write(c: Uint8Array) {
          if (failWrites > 0) {
            failWrites--;
            throw new Error("data channel closed");
          }
          got.push(...c);
        },
        async close() {
          uploads.push({ attrs: o.attributes ?? {}, to: o.destinationIdentities ?? [], mime: o.mimeType ?? "", bytes: got });
        },
      };
    },
  };
  const room = {
    localParticipant: opts.noBytes ? { ...lp, streamBytes: undefined } : lp,
    remoteParticipants: people,
    registerTextStreamHandler(_t: string, h: typeof text) {
      text = h;
    },
    unregisterTextStreamHandler() {
      text = undefined;
    },
    ...(opts.noBytes
      ? {}
      : {
          registerByteStreamHandler(_t: string, h: ByteHandler) {
            bytes = h;
          },
          unregisterByteStreamHandler() {
            bytes = undefined;
          },
        }),
    on(e: string, f: Handler) {
      (listeners[e] ||= []).push(f);
    },
    off(e: string, f: Handler) {
      listeners[e] = (listeners[e] || []).filter((x) => x !== f);
    },
  };
  const push = (event: unknown, from = "agent") => text?.({ readAll: async () => JSON.stringify(event) }, { identity: from });
  const stream = (attrs: Record<string, string>, data: number[], from = "agent") =>
    bytes?.({ info: { attributes: attrs, mimeType: "audio/mpeg" }, readAll: async () => [new Uint8Array(data.slice(0, 2)), new Uint8Array(data.slice(2))] }, { identity: from });
  return { room, calls, uploads, push, stream };
}

const isAgent = (p: RoomParticipantLike) => (p as { kind?: string }).kind === "agent";
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const newId = () => `client-${String(++n).padStart(6, "0")}`;
const rec = (size = 70_000) => ({ bytes: new Uint8Array(size).map((_, i) => i % 251), mime: "audio/webm;codecs=opus", durationMs: 4200, waveform: [10, 80, 40] });

function voiceMsg(p: Partial<WireMessage> = {}): ChatMessage {
  return {
    key: "c1",
    id: "v1",
    clientId: "c1",
    from: "meena",
    to: ["aarav"],
    text: "",
    lang: "ta",
    ts: 1,
    seq: 1,
    translations: {},
    receipts: {},
    kind: "voice",
    voice: { durationMs: 3000, waveform: [1, 2, 3], transcriptStatus: "pending" },
    ...p,
  };
}

test("a voice note uploads to the agent only, then sends with the same clientId", async () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  assert.equal(chat.voiceSupported, true);
  const r = rec();
  chat.sendVoice(r);
  const [m] = chat.getSnapshot().messages;
  assert.equal(m.kind, "voice");
  assert.equal(m.voice?.durationMs, 4200);
  assert.equal(outgoingStatus(m), "sending");
  await tick(10);
  assert.equal(f.uploads.length, 1);
  assert.deepEqual(f.uploads[0].to, ["agent"]);
  assert.equal(f.uploads[0].mime, "audio/webm;codecs=opus");
  assert.equal(f.uploads[0].bytes.length, r.bytes.length);
  const send = f.calls.find((c) => c.method === "dubash.chat.send")!;
  assert.deepEqual(send.body, { clientId: f.uploads[0].attrs.clientId, kind: "voice" });
  const sent = chat.getSnapshot().messages[0];
  assert.equal(outgoingStatus(sent), "sent");
  assert.equal(sent.local, undefined);
  // The sender's own recording plays from memory: no download.
  const own = await chat.fetchAudio(sent.id!, "original");
  assert.equal(own.bytes, r.bytes);
  assert.equal(f.calls.filter((c) => c.method === "dubash.chat.audio").length, 0);
  chat.destroy();
});

test("upload progress is reported while the recording streams", async () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  const seen = new Set<number>();
  chat.subscribe(() => {
    const p = chat.getSnapshot().messages[0]?.local?.progress;
    if (p != null) seen.add(Math.round(p * 100));
  });
  chat.sendVoice(rec(100_000)); // 4 chunks of 32 KB
  await tick(10);
  assert.deepEqual([...seen].sort((a, b) => a - b), [0, 33, 66, 98, 100].filter((x) => seen.has(x)));
  assert.ok(seen.size >= 4);
  chat.destroy();
});

test("a dropped upload retries the whole voice note with the same clientId", async () => {
  const f = fakeRoom({ failWrites: 1 });
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.sendVoice(rec());
  await tick(1000);
  assert.equal(f.uploads.length, 1);
  assert.equal(outgoingStatus(chat.getSnapshot().messages[0]), "sent");
  chat.destroy();
});

test("server says the upload never arrived: upload again instead of failing", async () => {
  let first = true;
  const f = fakeRoom({
    rpc: async (method) => {
      if (method === "dubash.chat.send" && first) {
        first = false;
        throw Object.assign(new Error("the recording didn't arrive"), { code: 2410 });
      }
      return JSON.stringify({ id: "v9", seq: 3, ts: 1 });
    },
  });
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.sendVoice(rec());
  await tick(1000);
  assert.equal(f.uploads.length, 2);
  assert.equal(new Set(f.uploads.map((u) => u.attrs.clientId)).size, 1);
  assert.equal(outgoingStatus(chat.getSnapshot().messages[0]), "sent");
  chat.destroy();
});

test("a rejected recording fails at once with a clear reason, and can be discarded", async () => {
  const f = fakeRoom({ rpc: async () => Promise.reject(Object.assign(new Error("bad"), { code: 2415 })) });
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.sendVoice(rec());
  await tick(20);
  const m = chat.getSnapshot().messages[0];
  assert.equal(m.local?.status, "failed");
  assert.match(m.local?.error ?? "", /couldn’t be used/);
  chat.discard(m.key);
  assert.equal(chat.getSnapshot().messages.length, 0);
  chat.destroy();
});

test("audio is fetched on demand, shared by parallel plays, cached, and only accepted from the agent", async () => {
  const f = fakeRoom({ rpc: async () => JSON.stringify({ mime: "audio/mpeg", size: 4, durationMs: 900 }) });
  const chat = new ChatClient(f.room, { isAgent, newId });
  const a = chat.fetchAudio("v1", "ta");
  const b = chat.fetchAudio("v1", "ta");
  await tick(0);
  const reqs = f.calls.filter((c) => c.method === "dubash.chat.audio");
  assert.equal(reqs.length, 1);
  assert.deepEqual({ id: reqs[0].body.id, variant: reqs[0].body.variant }, { id: "v1", variant: "ta" });
  const request = reqs[0].body.request as string;
  f.stream({ request }, [1, 2, 3, 4], "meena"); // a peer can't answer for the server
  f.stream({ request: "someone-else" }, [9, 9]);
  f.stream({ request }, [1, 2, 3, 4]);
  const [x, y] = await Promise.all([a, b]);
  assert.deepEqual([...x.bytes], [1, 2, 3, 4]);
  assert.equal(x, y);
  assert.equal(x.mime, "audio/mpeg");
  await chat.fetchAudio("v1", "ta");
  assert.equal(f.calls.filter((c) => c.method === "dubash.chat.audio").length, 1);
  chat.destroy();
});

test("a refused audio request rejects (and isn't cached)", async () => {
  const f = fakeRoom({ rpc: async () => Promise.reject(Object.assign(new Error("not yours"), { code: 2403 })) });
  const chat = new ChatClient(f.room, { isAgent, newId });
  await assert.rejects(chat.fetchAudio("v1", "original"));
  await assert.rejects(chat.fetchAudio("v1", "original"));
  assert.equal(f.calls.filter((c) => c.method === "dubash.chat.audio").length, 2);
  chat.destroy();
});

test("without byte streams voice notes are off", () => {
  const f = fakeRoom({ noBytes: true });
  const chat = new ChatClient(f.room, { isAgent, newId });
  assert.equal(chat.voiceSupported, false);
  chat.destroy();
});

test("server updates fill in the transcript and translated voice in place", () => {
  const f = fakeRoom();
  const chat = new ChatClient(f.room, { isAgent, newId });
  const base = { id: "v1", clientId: "x1", from: "meena", to: ["aarav"], text: "", lang: "ta", ts: 1, seq: 1, receipts: {}, kind: "voice" as const };
  f.push({ type: "message", message: { ...base, voice: { durationMs: 3000, waveform: [5], transcriptStatus: "pending" }, translations: { en: { status: "pending", audioStatus: "pending" } } } });
  f.push({ type: "translation", id: "v1", lang: "en", translation: { status: "done", text: "I'll come tomorrow", provider: "sarvam", audioStatus: "pending" } });
  f.push({ type: "message", message: { ...base, text: "நாளை வருகிறேன்", voice: { durationMs: 3000, waveform: [5], transcriptStatus: "done" }, translations: {} } });
  return tick(5).then(() => {
    const [m] = chat.getSnapshot().messages;
    assert.equal(chat.getSnapshot().messages.length, 1);
    assert.equal(m.text, "நாளை வருகிறேன்");
    assert.equal(m.translations.en.text, "I'll come tomorrow"); // not wiped by the later message event
    assert.equal(voiceDisplayFor(m, "aarav", "en").state, "voicing");
    assert.equal(chat.getSnapshot().unread, 1);
    chat.destroy();
  });
});

test("voiceDisplayFor: readers get translated voice and text first, with the original one tap away", () => {
  const meta = { durationMs: 2100, waveform: [3, 4], synthetic: true };
  const done = voiceMsg({ text: "நாளை வருகிறேன்", voice: { durationMs: 3000, waveform: [1], transcriptStatus: "done" }, translations: { en: { status: "done", text: "I'll come tomorrow", audioStatus: "done", audio: meta } } });
  assert.deepEqual(voiceDisplayFor(done, "aarav", "en"), {
    play: "en",
    alternate: "original",
    translatedAudio: meta,
    transcript: "I'll come tomorrow",
    altTranscript: "நாளை வருகிறேன்",
    state: "translated",
  });
  assert.equal(voiceDisplayFor(voiceMsg(), "aarav", "en").state, "transcribing");
  assert.equal(voiceDisplayFor(voiceMsg({ translations: { en: { status: "pending", audioStatus: "pending" } } }), "aarav", "en").state, "transcribing");
  const words = { text: "நாளை", voice: { durationMs: 1, waveform: [], transcriptStatus: "done" as const } };
  assert.equal(voiceDisplayFor(voiceMsg({ ...words, translations: { en: { status: "pending" } } }), "aarav", "en").state, "translating");
  const textOnly = voiceDisplayFor(voiceMsg({ ...words, translations: { en: { status: "done", text: "Tomorrow", audioStatus: "unavailable" } } }), "aarav", "en");
  assert.deepEqual([textOnly.state, textOnly.play, textOnly.transcript], ["textOnly", "original", "Tomorrow"]);
  assert.equal(voiceDisplayFor(voiceMsg({ ...words, translations: { en: { status: "done", text: "Tomorrow", audioStatus: "failed" } } }), "aarav", "en").state, "speechFailed");
  assert.equal(voiceDisplayFor(voiceMsg({ ...words, lang: "en", translations: { en: { status: "done", text: "நாளை", provider: "bypass", audioStatus: "none" } } }), "aarav", "en").state, "original");
  assert.equal(voiceDisplayFor(voiceMsg({ voice: { durationMs: 1, waveform: [], transcriptStatus: "failed" } }), "aarav", "en").state, "failed");
  assert.equal(voiceDisplayFor(voiceMsg({ ...words, text: "" }), "aarav", "en").state, "silent");
  assert.equal(voiceDisplayFor(voiceMsg(words), "aarav", "hi").state, "available"); // switched language
  // My own note: the original, with my words once known.
  const mine = voiceMsg({ ...words, from: "aarav" });
  assert.deepEqual(voiceDisplayFor(mine, "aarav", "en"), { play: "original", transcript: "நாளை", state: "original" });
  assert.equal(voiceDisplayFor({ ...mine, local: { status: "sending", queuedAt: 1 } }, "aarav", "en").state, "sending");
});

test("waveform helpers", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(65_400), "1:05");
  assert.deepEqual(fitWaveform([0, 10, 50, 20], 2), [10, 50]);
  assert.deepEqual(fitWaveform([], 3), [0, 0, 0]);
  const loudEnd = new Float32Array(1000).map((_, i) => (i >= 500 ? 0.5 : 0));
  const w = waveformFromSamples(loudEnd, 4);
  assert.deepEqual(w, [0, 0, 100, 100]);
});

test("a text typed right after a voice note doesn't overtake its upload", async () => {
  const f = fakeRoom();
  const slow = f.room.localParticipant.streamBytes!.bind(f.room.localParticipant);
  f.room.localParticipant.streamBytes = async (o) => {
    const w = await slow(o);
    return { write: async (c: Uint8Array) => { await tick(15); await w.write(c); }, close: () => w.close() };
  };
  const chat = new ChatClient(f.room, { isAgent, newId });
  chat.sendVoice(rec(100_000));
  chat.send("and one more thing");
  await tick(200);
  const sends = f.calls.filter((c) => c.method === "dubash.chat.send").map((c) => (c.body.kind === "voice" ? "voice" : "text"));
  assert.deepEqual(sends, ["voice", "text"]);
  chat.destroy();
});
