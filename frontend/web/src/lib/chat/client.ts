/**
 * In-call chat client, shared by the web app and the Android app.
 *
 * Canonical copy: frontend/web/src/lib/chat/client.ts. scripts/sync-tokens.mjs
 * copies it to mobile/src/chat/shared/client.ts and mobile/test/chat.test.ts
 * fails if the copies differ. No React, no platform imports: the room is passed
 * in, so this file also runs under `node --test`.
 *
 * Protocol (server side: backend/translator/src/chat.py):
 *   client -> agent  RPC  dubash.chat.send | sync | receipt | translate | audio
 *   agent -> client  text stream on "dubash.chat": message | translation | receipt | sync
 *   client <-> peer  data packet on "dubash.chat.typing" (ephemeral, lossy)
 * Voice notes:
 *   client -> agent  byte stream "dubash.chat.voice" (the recording), then send {kind: "voice"}
 *   agent -> client  byte stream "dubash.chat.audio" (only in answer to an `audio` request)
 */

export const CHAT_RPC = {
  send: "dubash.chat.send",
  sync: "dubash.chat.sync",
  receipt: "dubash.chat.receipt",
  translate: "dubash.chat.translate",
  audio: "dubash.chat.audio",
} as const;
export const CHAT_TOPIC = "dubash.chat";
export const TYPING_TOPIC = "dubash.chat.typing";
export const UPLOAD_TOPIC = "dubash.chat.voice";
export const AUDIO_TOPIC = "dubash.chat.audio";
export const CHAT_MAX_CHARS = 2000;
/** Mirrors backend/translator/src/config.py. */
export const VOICE_MAX_MS = 120_000;
export const VOICE_MIN_MS = 500;
export const VOICE_MAX_BYTES = 4 * 1024 * 1024;

const RPC_TIMEOUT_MS = 8000;
const SEND_BACKOFF_MS = [0, 800, 2000];
const WAIT_FOR_AGENT_MS = 15000;
const TYPING_SEND_EVERY_MS = 2500;
const TYPING_SHOW_FOR_MS = 4500;
const RECEIPT_BATCH_MS = 250;
const UPLOAD_CHUNK = 32 * 1024;
const AUDIO_WAIT_MS = 30_000;
const AUDIO_CACHE_BYTES = 24 * 1024 * 1024;

// --- wire types ------------------------------------------------------------------

export type TranslationStatus = "pending" | "done" | "failed";
/** A recording's shape, measured from the audio itself on the server. */
export interface AudioMeta {
  durationMs: number;
  waveform: number[];
  mime?: string;
  size?: number;
  /** AI-generated speech (translated voice), never a clone of the speaker. */
  synthetic?: boolean;
}
/** Translated speech: none = same language (play the original); unavailable = no voice for that language. */
export type AudioStatus = "pending" | "done" | "failed" | "unavailable" | "none" | "expired";
export interface Translation {
  status: TranslationStatus;
  text?: string;
  provider?: string;
  error?: string;
  audioStatus?: AudioStatus;
  audio?: AudioMeta;
}
export interface VoiceInfo extends AudioMeta {
  transcriptStatus: "pending" | "done" | "failed";
  /** Released by the server to stay within its memory budget. */
  expired?: boolean;
}
export type Receipt = "delivered" | "read";

export interface WireMessage {
  id: string;
  clientId: string;
  from: string;
  to: string[];
  text: string;
  lang?: string | null;
  langDetected?: boolean;
  ts: number;
  seq: number;
  translations: Record<string, Translation>;
  receipts: Record<string, Receipt>;
  /** Absent on text messages (older servers never send it). */
  kind?: "voice";
  voice?: VoiceInfo;
}

export type ChatEvent =
  | { type: "message"; message: WireMessage }
  | { type: "translation"; id: string; lang: string; source?: string | null; translation: Translation }
  | { type: "receipt"; ids: string[]; by: string; status: Receipt }
  | { type: "sync"; messages: WireMessage[]; latestSeq: number };

// --- client state ----------------------------------------------------------------

export type SendStatus = "sending" | "failed";

export interface ChatMessage extends Omit<WireMessage, "id" | "seq"> {
  /** Stable React key: the client id (set by the sender before the server knows it). */
  key: string;
  id?: string;
  seq?: number;
  /** Only on my own messages that the server hasn't accepted yet. */
  local?: { status: SendStatus; error?: string; queuedAt: number; /** voice upload, 0-1 */ progress?: number };
}

export interface ChatState {
  me: string;
  messages: ChatMessage[];
  unread: number;
  /** identity -> ms epoch until which "typing…" shows. */
  typing: Record<string, number>;
  /** "waiting": no translator in the call yet (messages queue until it arrives). */
  status: "ready" | "waiting";
  lastSeq: number;
}

/** What a sent message shows, from real events only. */
export function outgoingStatus(m: ChatMessage): "sending" | "failed" | "sent" | "delivered" | "read" {
  if (m.local) return m.local.status;
  const r = Object.values(m.receipts);
  if (r.includes("read")) return "read";
  if (r.includes("delivered")) return "delivered";
  return "sent";
}

// --- the room, as much of it as chat needs (livekit-client's Room fits) ---------

export interface RoomParticipantLike {
  identity: string;
  name?: string;
  attributes?: Record<string, string>;
}
export interface ByteWriterLike {
  write(chunk: Uint8Array): Promise<void>;
  close(): Promise<void>;
}
export interface ByteReaderLike {
  info: { attributes?: Record<string, string>; mimeType?: string };
  readAll(): Promise<Uint8Array[]>;
}
export interface RoomLike {
  localParticipant: {
    identity: string;
    performRpc(params: { destinationIdentity: string; method: string; payload: string; responseTimeout?: number }): Promise<string>;
    publishData(data: Uint8Array, options: { reliable?: boolean; topic?: string }): Promise<void>;
    /** Byte streams carry voice notes; without them voice notes are off. */
    streamBytes?(options: {
      name?: string;
      topic?: string;
      attributes?: Record<string, string>;
      destinationIdentities?: string[];
      mimeType?: string;
      totalSize?: number;
    }): Promise<ByteWriterLike>;
  };
  remoteParticipants: Map<string, RoomParticipantLike>;
  registerTextStreamHandler(topic: string, handler: (reader: { readAll(): Promise<string> }, participant: { identity: string }) => void): void;
  unregisterTextStreamHandler(topic: string): void;
  registerByteStreamHandler?(topic: string, handler: (reader: ByteReaderLike, participant: { identity: string }) => void): void;
  unregisterByteStreamHandler?(topic: string): void;
  on(event: string, listener: (...args: never[]) => void): unknown;
  off(event: string, listener: (...args: never[]) => void): unknown;
}

export interface ChatOptions {
  isAgent(p: RoomParticipantLike): boolean;
  newId?: () => string;
  now?: () => number;
}

type RpcFailure = Error & { code?: number };

function randomId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "");
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/** LiveKit's "unsupported method": the translator in this call predates chat. */
const RPC_UNSUPPORTED_METHOD = 1400;

/** The server never got the recording: upload it again rather than give up. */
const RPC_UPLOAD_MISSING = 2410;

/** App errors (2000 + HTTP-like code) and an agent without chat are final; transport errors are retried. */
function isFinal(err: RpcFailure): boolean {
  if (err.code === RPC_UPLOAD_MISSING) return false;
  return typeof err.code === "number" && (err.code >= 2000 || err.code === RPC_UNSUPPORTED_METHOD);
}

function friendly(err: RpcFailure): string {
  if (err.code === 2429) return "You’re sending messages too quickly.";
  if (err.code === 2413) return `Messages can be up to ${CHAT_MAX_CHARS} characters.`;
  if (err.code === 2403) return "You’re not in this call any more.";
  if (err.code === 2415) return "That recording couldn’t be used. Try recording again.";
  if (err.code === 2501) return "Voice notes aren’t available in this call.";
  if (err.code === RPC_UPLOAD_MISSING) return "The recording didn’t upload. Check your connection and try again.";
  if (err.code === RPC_UNSUPPORTED_METHOD) return "Chat isn’t available in this call: the translator needs updating.";
  return "Not sent. Check your connection and try again.";
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** A finished recording, as captured on the device. */
export interface Recording {
  bytes: Uint8Array;
  mime: string;
  durationMs: number;
  /** Loudness per bar (0-100) measured from the recording; the server re-measures it. */
  waveform: number[];
}
export interface AudioBlob {
  bytes: Uint8Array;
  mime: string;
}

export class ChatClient {
  private room: RoomLike;
  private opts: Required<ChatOptions>;
  private state: ChatState;
  private listeners = new Set<() => void>();
  private visible = false;
  private lastTypingSent = Number.NEGATIVE_INFINITY;
  private pendingReceipts: Record<Receipt, Set<string>> = { delivered: new Set(), read: new Set() };
  private receiptTimer: ReturnType<typeof setTimeout> | null = null;
  private typingTimer: ReturnType<typeof setTimeout> | null = null;
  private agentWaiters: (() => void)[] = [];
  private destroyed = false;
  /** Sends go out one at a time, so the server orders them as they were sent
   *  (a text typed right after a voice note must not overtake its upload). */
  private sendChain: Promise<void> = Promise.resolve();
  /** Voice notes not yet accepted by the server (kept for retries). */
  private recordings = new Map<string, Recording>();
  private audioCache = new Map<string, AudioBlob>();
  private audioCacheBytes = 0;
  private audioInflight = new Map<string, Promise<AudioBlob>>();
  private audioWaiters = new Map<string, { resolve: (b: AudioBlob) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  constructor(room: RoomLike, options: ChatOptions) {
    this.room = room;
    this.opts = { newId: randomId, now: Date.now, ...options };
    this.state = {
      me: room.localParticipant.identity || "",
      messages: [],
      unread: 0,
      typing: {},
      status: this.agent() ? "ready" : "waiting",
      lastSeq: 0,
    };
    room.registerTextStreamHandler(CHAT_TOPIC, this.onStream);
    room.registerByteStreamHandler?.(AUDIO_TOPIC, this.onAudio);
    room.on("dataReceived", this.onData);
    room.on("participantConnected", this.onPeople);
    room.on("participantDisconnected", this.onPeople);
    room.on("reconnected", this.onReconnected);
    room.on("connected", this.onConnected);
    room.on("signalConnected", this.onConnected);
    if (this.agent()) void this.sync();
  }

  /** My identity. Read live: before the room connects it is still empty. */
  private me(): string {
    return this.room.localParticipant.identity || this.state.me;
  }

  private onConnected = (): void => {
    const me = this.me();
    if (me && me !== this.state.me) this.set({ me });
    if (this.agent()) {
      this.onPeople();
      void this.sync();
    }
  };

  destroy(): void {
    this.destroyed = true;
    try {
      this.room.unregisterTextStreamHandler(CHAT_TOPIC);
      this.room.unregisterByteStreamHandler?.(AUDIO_TOPIC);
    } catch {
      // room already torn down
    }
    for (const w of this.audioWaiters.values()) {
      clearTimeout(w.timer);
      w.reject(new Error("chat closed"));
    }
    this.audioWaiters.clear();
    this.recordings.clear();
    this.audioCache.clear();
    this.room.off("dataReceived", this.onData);
    this.room.off("participantConnected", this.onPeople);
    this.room.off("participantDisconnected", this.onPeople);
    this.room.off("reconnected", this.onReconnected);
    this.room.off("connected", this.onConnected);
    this.room.off("signalConnected", this.onConnected);
    if (this.receiptTimer) clearTimeout(this.receiptTimer);
    if (this.typingTimer) clearTimeout(this.typingTimer);
    this.listeners.clear();
  }

  // -- store API (useSyncExternalStore) ------------------------------------------

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = (): ChatState => this.state;

  private set(patch: Partial<ChatState>): void {
    if (this.destroyed) return;
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  // -- actions --------------------------------------------------------------------

  /** Queue a message. Returns at once; delivery state shows on the message. */
  send(raw: string): void {
    const text = raw.replace(/\r\n/g, "\n").trim();
    if (!text) return;
    const clientId = this.opts.newId();
    const msg: ChatMessage = {
      key: clientId,
      clientId,
      from: this.me(),
      to: [],
      text: text.slice(0, CHAT_MAX_CHARS),
      ts: this.opts.now(),
      translations: {},
      receipts: {},
      local: { status: "sending", queuedAt: this.opts.now() },
    };
    this.set({ messages: [...this.state.messages, msg] });
    void this.deliver(clientId);
  }

  /** Voice notes need byte streams (every current LiveKit SDK has them). */
  get voiceSupported(): boolean {
    return typeof this.room.localParticipant.streamBytes === "function" && typeof this.room.registerByteStreamHandler === "function";
  }

  /** Queue a voice note. Uploads, then sends; progress and failures show on the message. */
  sendVoice(rec: Recording): void {
    const clientId = this.opts.newId();
    this.recordings.set(clientId, rec);
    const msg: ChatMessage = {
      key: clientId,
      clientId,
      from: this.me(),
      to: [],
      text: "",
      ts: this.opts.now(),
      translations: {},
      receipts: {},
      kind: "voice",
      voice: { durationMs: rec.durationMs, waveform: rec.waveform, transcriptStatus: "pending" },
      local: { status: "sending", queuedAt: this.opts.now(), progress: 0 },
    };
    this.set({ messages: [...this.state.messages, msg] });
    void this.deliver(clientId);
  }

  /** Remove one of my messages the server never accepted (a failed send I no longer want). */
  discard(key: string): void {
    const m = this.state.messages.find((x) => x.key === key);
    if (!m?.local || m.local.status !== "failed") return;
    this.recordings.delete(key);
    this.set({ messages: this.state.messages.filter((x) => x.key !== key) });
  }

  /**
   * A recording's bytes: the original ("original") or the speech translated
   * into a language (its code). Fetched from the agent only when someone
   * plays it, then cached; parallel requests share one download.
   */
  fetchAudio(id: string, variant: string): Promise<AudioBlob> {
    const key = `${id}|${variant}`;
    const hit = this.audioCache.get(key);
    if (hit) {
      this.audioCache.delete(key); // most recently used goes last
      this.audioCache.set(key, hit);
      return Promise.resolve(hit);
    }
    const running = this.audioInflight.get(key);
    if (running) return running;
    const p = this.requestAudio(id, variant).finally(() => this.audioInflight.delete(key));
    this.audioInflight.set(key, p);
    return p;
  }

  /** Re-send a failed message (same clientId, so the server can't duplicate it). */
  retry(key: string): void {
    this.patch(key, (m) => (m.local ? { ...m, local: { ...m.local, status: "sending", error: undefined, queuedAt: this.opts.now() } } : m));
    void this.deliver(key);
  }

  /** Ask for a message in a language (after a language switch, or to retry a failure). */
  async translate(id: string, lang: string): Promise<void> {
    this.patchById(id, (m) => ({
      ...m,
      voice: m.voice?.transcriptStatus === "failed" ? { ...m.voice, transcriptStatus: "pending" } : m.voice,
      translations: { ...m.translations, [lang]: m.kind === "voice" ? { status: "pending", audioStatus: "pending" } : { status: "pending" } },
    }));
    try {
      const raw = await this.rpc(CHAT_RPC.translate, { id, lang });
      const res = JSON.parse(raw) as { status: TranslationStatus; translation?: Translation };
      if (res.translation) this.applyTranslation(id, lang, res.translation);
    } catch {
      this.applyTranslation(id, lang, { status: "failed", error: "Couldn’t translate this message." });
    }
  }

  /** The chat is on screen (or not): visible chat marks incoming messages read. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) this.markRead();
  }

  markRead(): void {
    const me = this.me();
    const unread = this.state.messages.filter((m) => m.from !== me && m.id && m.receipts[me] !== "read");
    for (const m of unread) this.queueReceipt(m.id!, "read");
    if (this.state.unread) this.set({ unread: 0 });
  }

  /** Call on every keystroke; sends at most one typing ping every 2.5 s. */
  typing(): void {
    const now = this.opts.now();
    if (now - this.lastTypingSent < TYPING_SEND_EVERY_MS) return;
    this.lastTypingSent = now;
    this.room.localParticipant.publishData(enc.encode("1"), { reliable: false, topic: TYPING_TOPIC }).catch(() => {});
  }

  // -- delivery -----------------------------------------------------------------------

  private deliver(clientId: string): Promise<void> {
    const run = this.sendChain.then(() => this.deliverNow(clientId));
    this.sendChain = run.catch(() => {});
    return run;
  }

  private async deliverNow(clientId: string): Promise<void> {
    for (let attempt = 0; attempt < SEND_BACKOFF_MS.length; attempt++) {
      if (this.destroyed) return;
      const msg = this.state.messages.find((m) => m.key === clientId);
      if (!msg?.local) return; // already accepted (e.g. via a sync)
      if (SEND_BACKOFF_MS[attempt]) await new Promise((r) => setTimeout(r, SEND_BACKOFF_MS[attempt]));
      if (!(await this.waitForAgent())) {
        this.fail(clientId, "Translator isn’t in the call yet. Try again in a moment.");
        return;
      }
      try {
        const rec = msg.kind === "voice" ? this.recordings.get(clientId) : undefined;
        if (msg.kind === "voice") {
          if (!rec) {
            this.fail(clientId, "The recording is gone. Record it again.");
            return;
          }
          await this.upload(clientId, rec);
        }
        const body = msg.kind === "voice" ? { clientId, kind: "voice" } : { clientId, text: msg.text };
        const raw = await this.rpc(CHAT_RPC.send, body);
        const ack = JSON.parse(raw) as { id: string; seq: number; ts: number };
        this.patch(clientId, (m) => (m.id ? m : { ...m, id: ack.id, seq: ack.seq, ts: ack.ts, local: undefined }));
        this.bumpSeq(ack.seq);
        if (rec) {
          // The sender plays their own recording from memory, never re-downloading it.
          this.cacheAudio(`${ack.id}|original`, { bytes: rec.bytes, mime: rec.mime });
          this.recordings.delete(clientId);
        }
        return;
      } catch (err) {
        const e = err as RpcFailure;
        if (isFinal(e) || attempt === SEND_BACKOFF_MS.length - 1) {
          this.fail(clientId, friendly(e));
          return;
        }
      }
    }
  }

  private async upload(clientId: string, rec: Recording): Promise<void> {
    const agent = this.agent();
    const lp = this.room.localParticipant;
    if (!agent || !lp.streamBytes) throw Object.assign(new Error("voice unsupported"), { code: 2501 });
    const total = rec.bytes.byteLength;
    const writer = await lp.streamBytes({
      name: "voice-note",
      topic: UPLOAD_TOPIC,
      destinationIdentities: [agent.identity],
      mimeType: rec.mime,
      attributes: { clientId },
      totalSize: total,
    });
    for (let i = 0; i < total; i += UPLOAD_CHUNK) {
      await writer.write(rec.bytes.subarray(i, i + UPLOAD_CHUNK));
      const progress = Math.min(1, (i + UPLOAD_CHUNK) / total);
      this.patch(clientId, (m) => (m.local ? { ...m, local: { ...m.local, progress } } : m));
    }
    await writer.close();
  }

  private async requestAudio(id: string, variant: string): Promise<AudioBlob> {
    if (!this.voiceSupported) throw new Error("Voice notes aren’t supported here.");
    const request = this.opts.newId();
    const arrived = new Promise<AudioBlob>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.audioWaiters.delete(request);
        reject(new Error("The recording took too long to arrive."));
      }, AUDIO_WAIT_MS);
      this.audioWaiters.set(request, { resolve, reject, timer });
    });
    try {
      await this.rpc(CHAT_RPC.audio, { id, variant, request });
    } catch (err) {
      const w = this.audioWaiters.get(request);
      if (w) clearTimeout(w.timer);
      this.audioWaiters.delete(request);
      throw err;
    }
    const blob = await arrived;
    this.cacheAudio(`${id}|${variant}`, blob);
    return blob;
  }

  private onAudio = (reader: ByteReaderLike, from: { identity: string }): void => {
    const sender = this.room.remoteParticipants.get(from.identity);
    const w = this.audioWaiters.get(reader.info.attributes?.request ?? "");
    if (!sender || !this.opts.isAgent(sender) || !w) {
      reader.readAll().catch(() => {}); // drain and ignore
      return;
    }
    this.audioWaiters.delete(reader.info.attributes!.request!);
    clearTimeout(w.timer);
    reader
      .readAll()
      .then((chunks) => {
        const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
        let at = 0;
        for (const c of chunks) {
          bytes.set(c, at);
          at += c.byteLength;
        }
        w.resolve({ bytes, mime: reader.info.mimeType || "audio/mpeg" });
      })
      .catch((err: Error) => w.reject(err));
  };

  private cacheAudio(key: string, blob: AudioBlob): void {
    const old = this.audioCache.get(key);
    if (old) this.audioCacheBytes -= old.bytes.byteLength;
    this.audioCache.delete(key);
    this.audioCache.set(key, blob);
    this.audioCacheBytes += blob.bytes.byteLength;
    for (const [k, v] of this.audioCache) {
      if (this.audioCacheBytes <= AUDIO_CACHE_BYTES || k === key) break;
      this.audioCache.delete(k);
      this.audioCacheBytes -= v.bytes.byteLength;
    }
  }

  private fail(key: string, error: string): void {
    this.patch(key, (m) => (m.local ? { ...m, local: { ...m.local, status: "failed", error } } : m));
  }

  private waitForAgent(): Promise<boolean> {
    if (this.agent()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = (ok: boolean) => {
        clearTimeout(timer);
        this.agentWaiters = this.agentWaiters.filter((w) => w !== onArrive);
        resolve(ok);
      };
      const onArrive = () => done(true);
      const timer = setTimeout(() => done(false), WAIT_FOR_AGENT_MS);
      this.agentWaiters.push(onArrive);
    });
  }

  private agent(): RoomParticipantLike | undefined {
    for (const p of this.room.remoteParticipants.values()) if (this.opts.isAgent(p)) return p;
    return undefined;
  }

  private rpc(method: string, body: unknown): Promise<string> {
    const agent = this.agent();
    if (!agent) return Promise.reject(Object.assign(new Error("no agent"), { code: 1 }));
    return this.room.localParticipant.performRpc({
      destinationIdentity: agent.identity,
      method,
      payload: JSON.stringify(body),
      responseTimeout: RPC_TIMEOUT_MS,
    });
  }

  /** Fetch whatever was missed (first join, reconnect, translator restart). */
  private async sync(): Promise<void> {
    try {
      await this.rpc(CHAT_RPC.sync, { after: this.state.lastSeq });
    } catch {
      // The stream will carry new events anyway; a later reconnect syncs again.
    }
  }

  // -- incoming ------------------------------------------------------------------------

  private onStream = (reader: { readAll(): Promise<string> }, from: { identity: string }): void => {
    const sender = this.room.remoteParticipants.get(from.identity);
    if (!sender || !this.opts.isAgent(sender)) return; // only the agent speaks for the server
    reader
      .readAll()
      .then((raw) => this.apply(JSON.parse(raw) as ChatEvent))
      .catch(() => {});
  };

  /** Exposed for tests: apply one server event. */
  apply(ev: ChatEvent): void {
    if (ev.type === "message") this.upsert([ev.message], true);
    else if (ev.type === "sync") {
      this.upsert(ev.messages, false);
      this.bumpSeq(ev.latestSeq);
    } else if (ev.type === "translation") this.applyTranslation(ev.id, ev.lang, ev.translation, ev.source);
    else if (ev.type === "receipt") {
      const ids = new Set(ev.ids);
      this.set({
        messages: this.state.messages.map((m) =>
          m.id && ids.has(m.id) && m.receipts[ev.by] !== "read" ? { ...m, receipts: { ...m.receipts, [ev.by]: ev.status } } : m,
        ),
      });
    }
  }

  private upsert(incoming: WireMessage[], live: boolean): void {
    const me = this.me();
    if (me !== this.state.me) this.state = { ...this.state, me };
    const byId = new Map(this.state.messages.filter((m) => m.id).map((m) => [m.id!, m]));
    const byClient = new Map(this.state.messages.map((m) => [m.key, m]));
    let next = [...this.state.messages];
    let unread = this.state.unread;
    for (const w of incoming) {
      const existing = byId.get(w.id) ?? (w.from === me ? byClient.get(w.clientId) : undefined);
      const merged: ChatMessage = {
        ...w,
        key: existing?.key ?? w.clientId,
        // Keep translations that arrived before this (e.g. via a separate event).
        translations: { ...(existing?.translations ?? {}), ...w.translations },
        receipts: { ...(existing?.receipts ?? {}), ...w.receipts },
        local: undefined,
      };
      if (existing) next = next.map((m) => (m === existing ? merged : m));
      else {
        next.push(merged);
        if (w.from !== me) {
          if (this.visible) this.queueReceipt(w.id, "read");
          else {
            if (w.receipts[me] !== "read") unread += 1;
            if (!w.receipts[me]) this.queueReceipt(w.id, "delivered");
          }
        }
      }
      this.bumpSeq(w.seq, false);
      if (live && w.from !== me) {
        const typing = { ...this.state.typing };
        delete typing[w.from];
        this.state = { ...this.state, typing };
      }
    }
    next.sort(order);
    this.set({ messages: next, unread });
  }

  private applyTranslation(id: string, lang: string, t: Translation, source?: string | null): void {
    this.patchById(id, (m) => ({
      ...m,
      lang: source ?? m.lang,
      translations: { ...m.translations, [lang]: t },
    }));
  }

  private onData = (payload: Uint8Array, participant?: { identity: string }, _kind?: unknown, topic?: string): void => {
    if (topic !== TYPING_TOPIC || !participant || dec.decode(payload) !== "1") return;
    this.set({ typing: { ...this.state.typing, [participant.identity]: this.opts.now() + TYPING_SHOW_FOR_MS } });
    if (this.typingTimer) clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => {
      const now = this.opts.now();
      this.set({ typing: Object.fromEntries(Object.entries(this.state.typing).filter(([, until]) => until > now)) });
    }, TYPING_SHOW_FOR_MS + 50);
  };

  private onPeople = (): void => {
    const hasAgent = Boolean(this.agent());
    const was = this.state.status;
    this.set({ status: hasAgent ? "ready" : "waiting" });
    if (hasAgent && was === "waiting") {
      for (const w of [...this.agentWaiters]) w();
      void this.sync();
    }
  };

  private onReconnected = (): void => {
    void this.sync();
    for (const m of this.state.messages) if (m.local?.status === "sending") void this.deliver(m.key);
  };

  // -- receipts -----------------------------------------------------------------------

  private queueReceipt(id: string, status: Receipt): void {
    this.pendingReceipts[status].add(id);
    if (status === "read") this.pendingReceipts.delivered.delete(id);
    if (this.receiptTimer) return;
    this.receiptTimer = setTimeout(() => {
      this.receiptTimer = null;
      for (const s of ["delivered", "read"] as const) {
        const ids = [...this.pendingReceipts[s]];
        this.pendingReceipts[s].clear();
        if (!ids.length) continue;
        // Record locally so we never send the same receipt twice.
        const me = this.me();
        this.set({
          messages: this.state.messages.map((m) => (m.id && ids.includes(m.id) && m.receipts[me] !== "read" ? { ...m, receipts: { ...m.receipts, [me]: s } } : m)),
        });
        this.rpc(CHAT_RPC.receipt, { ids, status: s }).catch(() => {});
      }
    }, RECEIPT_BATCH_MS);
  }

  // -- helpers -----------------------------------------------------------------------

  private bumpSeq(seq: number, emit = true): void {
    if (seq > this.state.lastSeq) {
      if (emit) this.set({ lastSeq: seq });
      else this.state = { ...this.state, lastSeq: seq };
    }
  }

  private patch(key: string, fn: (m: ChatMessage) => ChatMessage): void {
    const next = this.state.messages.map((m) => (m.key === key ? fn(m) : m));
    next.sort(order);
    this.set({ messages: next });
  }

  private patchById(id: string, fn: (m: ChatMessage) => ChatMessage): void {
    this.set({ messages: this.state.messages.map((m) => (m.id === id ? fn(m) : m)) });
  }
}

/** Server order (seq); messages the server hasn't accepted yet go last, in send order. */
function order(a: ChatMessage, b: ChatMessage): number {
  if (a.seq != null && b.seq != null) return a.seq - b.seq;
  if (a.seq != null) return -1;
  if (b.seq != null) return 1;
  return a.ts - b.ts;
}

// --- presentation helpers (same wording on web and Android) -----------------------

export interface DisplayText {
  /** What to show as the message. */
  primary: string;
  /** The other version, for "Show original" / "Show translation". */
  alternate?: string;
  state: "original" | "translated" | "translating" | "failed" | "available";
}

/**
 * Which text an incoming message shows for a reader listening in `myLang`.
 * "available": there's no translation into the reader's current language yet
 * (e.g. they switched language); offer "Translate".
 */
export function displayFor(m: ChatMessage, me: string, myLang: string | undefined): DisplayText {
  if (m.from === me || !myLang || myLang === "none") return { primary: m.text, state: "original" };
  const t = m.translations[myLang];
  const sameLanguage = m.lang === myLang && m.langDetected !== false;
  if (!t) return sameLanguage ? { primary: m.text, state: "original" } : { primary: m.text, state: "available" };
  if (t.status === "pending" && sameLanguage) return { primary: m.text, state: "original" };
  if (t.status === "pending") return { primary: m.text, state: "translating" };
  if (t.status === "failed") return { primary: m.text, state: "failed" };
  if (t.provider === "bypass" || !t.text || t.text === m.text) return { primary: m.text, state: "original" };
  return { primary: t.text, alternate: m.text, state: "translated" };
}

/** Split text into plain runs and http(s) links, for safe rendering (no HTML). */
export function linkify(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  const re = /\bhttps?:\/\/[^\s<>"']+/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const url = m[0].replace(/[),.!?]+$/, "");
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: url, href: url });
    last = m.index! + url.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// --- voice notes: what to play and show (same wording on web and Android) ------------

export interface VoiceDisplay {
  /** Recording to play first: "original" or a language code (translated speech). */
  play: string;
  /** The other recording, for "Original voice" / "Translated voice". */
  alternate?: string;
  /** Translated speech details (AI voice) when there is one. */
  translatedAudio?: AudioMeta;
  /** Text under the recording: translated transcript first for readers. */
  transcript?: string;
  /** The other text, for "Show original" / "Show translation". */
  altTranscript?: string;
  state:
    | "sending" //       mine, uploading
    | "transcribing" //  waiting for the words
    | "translating" //   words known, translation running
    | "voicing" //       translated text ready, translated voice being made
    | "translated" //    translated voice + text
    | "textOnly" //      translated text, original voice (no AI voice for this language)
    | "speechFailed" //  translated text, voice couldn't be made (retry)
    | "original" //      nothing to translate (same language, or my own)
    | "silent" //        no speech found
    | "available" //     not in the reader's current language yet (offer Translate)
    | "failed"; //       couldn't transcribe or translate (retry)
}

export function voiceDisplayFor(m: ChatMessage, me: string, myLang: string | undefined): VoiceDisplay {
  const v = m.voice;
  const words = v?.transcriptStatus === "done" ? m.text : undefined;
  if (m.from === me || !myLang || myLang === "none") {
    if (m.local) return { play: "original", state: m.local.status === "failed" ? "failed" : "sending" };
    if (v?.transcriptStatus === "pending") return { play: "original", state: "transcribing" };
    if (v?.transcriptStatus === "done" && !m.text) return { play: "original", state: "silent" };
    return { play: "original", transcript: words, state: "original" };
  }
  const t = m.translations[myLang];
  if (v?.transcriptStatus === "failed" || t?.status === "failed") return { play: "original", transcript: words, state: "failed" };
  if (v?.transcriptStatus === "done" && !m.text.trim()) return { play: "original", state: "silent" };
  const sameLanguage = m.lang === myLang && m.langDetected !== false;
  if (!t) {
    if (v?.transcriptStatus === "pending") return { play: "original", state: "transcribing" };
    return sameLanguage ? { play: "original", transcript: words, state: "original" } : { play: "original", transcript: words, state: "available" };
  }
  if (t.status === "pending") return { play: "original", transcript: words, state: v?.transcriptStatus === "pending" ? "transcribing" : "translating" };
  const translated = t.text && t.text !== m.text ? t.text : undefined;
  const text = translated
    ? { transcript: translated, altTranscript: m.text }
    : { transcript: words };
  switch (t.audioStatus) {
    case "done":
      return { play: myLang, alternate: "original", translatedAudio: t.audio, ...text, state: "translated" };
    case "pending":
      return { play: "original", ...text, state: "voicing" };
    case "failed":
      return { play: "original", ...text, state: "speechFailed" };
    case "unavailable":
    case "expired":
      return { play: "original", ...text, state: translated ? "textOnly" : "original" };
    default: // "none": same language
      return { play: "original", ...text, state: translated ? "textOnly" : "original" };
  }
}

/** m:ss for a duration in ms. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Resample a waveform to `bars` bars (peak per bar), for any bubble width. */
export function fitWaveform(w: number[], bars: number): number[] {
  if (!w.length) return Array(bars).fill(0);
  return Array.from({ length: bars }, (_, i) => {
    const a = Math.floor((i * w.length) / bars);
    const b = Math.max(a + 1, Math.floor(((i + 1) * w.length) / bars));
    return Math.max(...w.slice(a, b));
  });
}

/** Waveform (0-100 per bar) from raw samples, measured the same way as the server. */
export function waveformFromSamples(samples: Float32Array, bars = 48): number[] {
  if (!samples.length) return Array(bars).fill(0);
  const rms: number[] = [];
  for (let i = 0; i < bars; i++) {
    const a = Math.floor((i * samples.length) / bars);
    const b = Math.floor(((i + 1) * samples.length) / bars);
    let sum = 0;
    for (let j = a; j < b; j++) sum += samples[j] * samples[j];
    rms.push(b > a ? Math.sqrt(sum / (b - a)) : 0);
  }
  const peak = Math.max(...rms);
  return peak <= 1e-5 ? rms.map(() => 0) : rms.map((r) => Math.round(Math.sqrt(r / peak) * 100));
}
