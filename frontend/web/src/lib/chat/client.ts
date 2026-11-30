/**
 * In-call chat client, shared by the web app and the Android app.
 *
 * Canonical copy: frontend/web/src/lib/chat/client.ts. scripts/sync-tokens.mjs
 * copies it to mobile/src/chat/shared/client.ts and mobile/test/chat.test.ts
 * fails if the copies differ. No React, no platform imports: the room is passed
 * in, so this file also runs under `node --test`.
 *
 * Protocol (server side: backend/translator/src/chat.py):
 *   client -> agent  RPC  dubash.chat.send | sync | receipt | translate
 *   agent -> client  text stream on "dubash.chat": message | translation | receipt | sync
 *   client <-> peer  data packet on "dubash.chat.typing" (ephemeral, lossy)
 */

export const CHAT_RPC = {
  send: "dubash.chat.send",
  sync: "dubash.chat.sync",
  receipt: "dubash.chat.receipt",
  translate: "dubash.chat.translate",
} as const;
export const CHAT_TOPIC = "dubash.chat";
export const TYPING_TOPIC = "dubash.chat.typing";
export const CHAT_MAX_CHARS = 2000;

const RPC_TIMEOUT_MS = 8000;
const SEND_BACKOFF_MS = [0, 800, 2000];
const WAIT_FOR_AGENT_MS = 15000;
const TYPING_SEND_EVERY_MS = 2500;
const TYPING_SHOW_FOR_MS = 4500;
const RECEIPT_BATCH_MS = 250;

// --- wire types ------------------------------------------------------------------

export type TranslationStatus = "pending" | "done" | "failed";
export interface Translation {
  status: TranslationStatus;
  text?: string;
  provider?: string;
  error?: string;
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
  local?: { status: SendStatus; error?: string; queuedAt: number };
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
export interface RoomLike {
  localParticipant: {
    identity: string;
    performRpc(params: { destinationIdentity: string; method: string; payload: string; responseTimeout?: number }): Promise<string>;
    publishData(data: Uint8Array, options: { reliable?: boolean; topic?: string }): Promise<void>;
  };
  remoteParticipants: Map<string, RoomParticipantLike>;
  registerTextStreamHandler(topic: string, handler: (reader: { readAll(): Promise<string> }, participant: { identity: string }) => void): void;
  unregisterTextStreamHandler(topic: string): void;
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

/** App errors (2000 + HTTP-like code) and an agent without chat are final; transport errors are retried. */
function isFinal(err: RpcFailure): boolean {
  return typeof err.code === "number" && (err.code >= 2000 || err.code === RPC_UNSUPPORTED_METHOD);
}

function friendly(err: RpcFailure): string {
  if (err.code === 2429) return "You’re sending messages too quickly.";
  if (err.code === 2413) return `Messages can be up to ${CHAT_MAX_CHARS} characters.`;
  if (err.code === 2403) return "You’re not in this call any more.";
  if (err.code === RPC_UNSUPPORTED_METHOD) return "Chat isn’t available in this call: the translator needs updating.";
  return "Not sent. Check your connection and try again.";
}

const enc = new TextEncoder();
const dec = new TextDecoder();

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
    } catch {
      // room already torn down
    }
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

  /** Re-send a failed message (same clientId, so the server can't duplicate it). */
  retry(key: string): void {
    this.patch(key, (m) => (m.local ? { ...m, local: { ...m.local, status: "sending", error: undefined, queuedAt: this.opts.now() } } : m));
    void this.deliver(key);
  }

  /** Ask for a message in a language (after a language switch, or to retry a failure). */
  async translate(id: string, lang: string): Promise<void> {
    this.patchById(id, (m) => ({ ...m, translations: { ...m.translations, [lang]: { status: "pending" } } }));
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

  private async deliver(clientId: string): Promise<void> {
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
        const raw = await this.rpc(CHAT_RPC.send, { clientId, text: msg.text });
        const ack = JSON.parse(raw) as { id: string; seq: number; ts: number };
        this.patch(clientId, (m) => (m.id ? m : { ...m, id: ack.id, seq: ack.seq, ts: ack.ts, local: undefined }));
        this.bumpSeq(ack.seq);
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
