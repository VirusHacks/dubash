"use client";

import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import {
  CHAT_MAX_CHARS,
  displayFor,
  linkify,
  outgoingStatus,
  voiceDisplayFor,
  type ChatClient,
  type ChatMessage,
  type ChatState,
  type Recording,
} from "@/lib/chat/client";
import { VoiceNote } from "./voice/VoiceNote";
import { PreviewBar, RecordingBar } from "./voice/RecorderBar";
import { recordingSupported, useRecorder } from "./voice/useRecorder";
import { onPlaybackActive, stopVoice } from "./voice/player";
import { callMicHeld, subscribeCallMic } from "./voice/callMic";
import { getLanguageByCode } from "@/lib/languages";
import { NATIVE_LANG } from "@/lib/config";
import { Icon } from "@/components/Icon";
import { copyText } from "@/components/ui";

const GROUP_GAP_MS = 2 * 60_000;
const STAMP_GAP_MS = 15 * 60_000;

const langName = (code?: string | null) => (code ? (getLanguageByCode(code)?.name ?? code) : "");

function time(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * The conversation: bubbles grouped by sender (Messages-style), translation and
 * delivery state under each group, a typing indicator and the composer.
 * State lives in ChatClient at call level, so closing this view loses nothing.
 */
export default function ChatView({
  chat,
  state,
  myLang,
  names,
  visible,
  offline,
  onCopied,
  holdMic,
}: {
  chat: ChatClient | null;
  state: ChatState;
  myLang: string;
  names: Map<string, string>;
  visible: boolean;
  offline: boolean;
  onCopied: () => void;
  /** Pause the call mic while a voice note records or plays; returns the release. */
  holdMic: () => () => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const atBottom = useRef(true);
  const [newBelow, setNewBelow] = useState(0);
  const lastCount = useRef(state.messages.length);

  // A voice note playing out loud must not leak into the live call.
  useEffect(() => {
    let release: (() => void) | null = null;
    onPlaybackActive((active) => {
      if (active && !release) release = holdMic();
      else if (!active && release) {
        release();
        release = null;
      }
    });
    return () => {
      onPlaybackActive(null);
      stopVoice();
      release?.();
    };
  }, [holdMic]);
  const micHeld = useSyncExternalStore(subscribeCallMic, callMicHeld, () => false);

  // Visible chat = read. Tell the client so it sends real read receipts.
  useEffect(() => {
    chat?.setVisible(visible);
  }, [chat, visible]);
  useEffect(() => {
    if (visible && state.unread) chat?.markRead();
  }, [chat, visible, state.unread]);

  // Follow new messages only if the reader is already at the bottom.
  useLayoutEffect(() => {
    const el = listRef.current;
    const added = state.messages.length - lastCount.current;
    lastCount.current = state.messages.length;
    if (!el || added <= 0) return;
    const mine = state.messages.at(-1)?.from === state.me;
    if (atBottom.current || mine) {
      el.scrollTop = el.scrollHeight;
    } else {
      setNewBelow((n) => n + added);
    }
  }, [state.messages, state.me]);

  // Opening the chat lands on the latest message.
  useLayoutEffect(() => {
    if (visible && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
      atBottom.current = true;
    }
  }, [visible]);

  const onScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (atBottom.current) setNewBelow(0);
  }, []);

  const jump = () => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    setNewBelow(0);
  };

  // ChatClient drops entries once they expire, so everything here is current.
  const typingNames = Object.keys(state.typing)
    .filter((id) => id !== state.me)
    .map((id) => names.get(id) ?? "Someone");

  // Messages that arrived before a language switch: one quiet offer, not a label on each.
  const untranslated = state.messages.filter(
    (m) => m.id && (m.kind === "voice" ? voiceDisplayFor(m, state.me, myLang).state : displayFor(m, state.me, myLang).state) === "available",
  );

  const peers = [...names.entries()];
  const peerName = peers.length === 1 ? peers[0][1].split(" ")[0] : "everyone";

  return (
    <div className="chat">
      {(offline || state.status === "waiting") && (
        <p className="chat-banner" role="status">
          {offline ? <Icon name="offline" size={16} /> : <span className="spinner spinner-sm" aria-hidden />}
          {offline
            ? "Reconnecting… messages send when you’re back."
            : "Waiting for the translator to join. Messages will send when it does."}
        </p>
      )}
      {micHeld && (
        <p className="chat-banner is-quiet" role="status">
          <Icon name="micOff" size={16} />
          Your call mic is paused while the voice note plays or records.
        </p>
      )}

      <div
        ref={listRef}
        className="chat-list"
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Messages"
      >
        {state.messages.length === 0 ? (
          <div className="chat-empty">
            <span className="chat-empty-icon">
              <Icon name="chat" size={26} />
            </span>
            <p className="t-heading">Type or speak in {langName(myLang === NATIVE_LANG ? "en" : myLang) || "your language"}</p>
            <p className="t-secondary">
              Each message and voice note is translated for {peerName} as you send it. You can always see or hear the original.
            </p>
          </div>
        ) : (
          state.messages.map((m, i) => {
            const prev = state.messages[i - 1];
            const next = state.messages[i + 1];
            const startsGroup = !prev || prev.from !== m.from || m.ts - prev.ts > GROUP_GAP_MS;
            const endsGroup = !next || next.from !== m.from || next.ts - m.ts > GROUP_GAP_MS;
            const stamp = !prev || m.ts - prev.ts > STAMP_GAP_MS;
            return (
              <Fragment key={m.key}>
                {stamp && <p className="chat-stamp">{time(m.ts)}</p>}
                <Bubble
                  groupTranslated={!endsGroup && next ? displayFor(next, state.me, myLang).state === "translated" : false}
                  m={m}
                  me={state.me}
                  myLang={myLang}
                  sender={names.get(m.from) ?? "Someone"}
                  startsGroup={startsGroup}
                  endsGroup={endsGroup}
                  chat={chat}
                  onCopied={onCopied}
                />
              </Fragment>
            );
          })
        )}
        {typingNames.length > 0 && (
          <div className="chat-row chat-row-in" aria-label={`${typingNames.join(", ")} is typing`}>
            <span className="chat-typing" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
      </div>

      {newBelow > 0 && (
        <button type="button" className="chat-jump" onClick={jump}>
          {newBelow === 1 ? "1 new message" : `${newBelow} new messages`}
          <Icon name="chevronDown" size={16} />
        </button>
      )}

      {untranslated.length > 0 && (
        <button type="button" className="chat-offer" onClick={() => untranslated.forEach((m) => chat?.translate(m.id!, myLang))}>
          <Icon name="languages" size={16} />
          {untranslated.length === 1 ? "1 earlier message isn’t" : `${untranslated.length} earlier messages aren’t`} in{" "}
          {langName(myLang)} · Translate
        </button>
      )}

      <Composer chat={chat} myLang={myLang} disabled={!chat} holdMic={holdMic} />
    </div>
  );
}

// --- one message -------------------------------------------------------------------

const Bubble = memo(function Bubble({
  groupTranslated,
  m,
  me,
  myLang,
  sender,
  startsGroup,
  endsGroup,
  chat,
  onCopied,
}: {
  /** The next bubble in this group is translated too: it carries the label. */
  groupTranslated: boolean;
  m: ChatMessage;
  me: string;
  myLang: string;
  sender: string;
  startsGroup: boolean;
  endsGroup: boolean;
  chat: ChatClient | null;
  onCopied: () => void;
}) {
  const mine = m.from === me;
  const shown = displayFor(m, me, myLang);
  const [showOriginal, setShowOriginal] = useState(false);
  const text = shown.state === "translated" && showOriginal ? m.text : shown.primary;
  const status = mine ? outgoingStatus(m) : null;

  if (m.kind === "voice") {
    return <VoiceRow m={m} me={me} myLang={myLang} sender={sender} startsGroup={startsGroup} endsGroup={endsGroup} chat={chat} />;
  }

  async function copy() {
    if (await copyText(text)) onCopied();
  }

  return (
    <div
      className={`chat-row ${mine ? "chat-row-out" : "chat-row-in"}${startsGroup ? " is-first" : ""}${endsGroup ? " is-last" : ""}`}
    >
      {!mine && startsGroup && <span className="chat-sender">{sender}</span>}
      <div className="chat-bubble-wrap">
        <div
          className={`chat-bubble${status === "failed" ? " is-failed" : ""}${shown.state === "translating" ? " is-translating" : ""}${shown.state === "translated" ? " is-toggle" : ""}`}
          lang={shown.state === "translated" && !showOriginal ? myLang : (m.lang ?? undefined)}
          {...(shown.state === "translated"
            ? {
                role: "button",
                tabIndex: 0,
                "aria-pressed": showOriginal,
                "aria-label": `${text}. ${showOriginal ? "Original. Show translation" : `Translated from ${langName(m.lang)}. Show original`}`,
                onClick: (e: React.MouseEvent) => {
                  if ((e.target as HTMLElement).closest("a")) return; // links stay links
                  setShowOriginal((v) => !v);
                },
                onKeyDown: (e: React.KeyboardEvent) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setShowOriginal((v) => !v);
                  }
                },
              }
            : {})}
        >
          {linkify(text).map((part, i) =>
            part.href ? (
              <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow">
                {part.text}
              </a>
            ) : (
              <Fragment key={i}>{part.text}</Fragment>
            ),
          )}
        </div>
        <button type="button" className="chat-copy" onClick={copy} aria-label="Copy message">
          <Icon name="copy" size={14} />
        </button>
      </div>

      {/* Translation line (incoming) */}
      {/* One label per run of translated bubbles; a bubble showing its original always says so. */}
      {!mine && shown.state === "translated" && (showOriginal || !groupTranslated) && (
        <button type="button" className="chat-meta chat-meta-btn" onClick={() => setShowOriginal((v) => !v)}>
          <Icon name="languages" size={13} />
          {showOriginal ? `Original ${langName(m.lang)} · Show translation` : `Translated from ${langName(m.lang)} · Show original`}
        </button>
      )}
      {!mine && shown.state === "translating" && (
        <span className="chat-meta">
          <span className="spinner spinner-sm" aria-hidden />
          Translating into {langName(myLang)}…
        </span>
      )}
      {!mine && shown.state === "failed" && m.id && (
        <button type="button" className="chat-meta chat-meta-btn is-warn" onClick={() => chat?.translate(m.id!, myLang)}>
          <Icon name="retry" size={13} />
          Couldn’t translate · Retry
        </button>
      )}

      {/* Delivery line (outgoing): only states backed by real events */}
      {mine && status === "failed" && (
        <button type="button" className="chat-meta chat-meta-btn is-warn" onClick={() => chat?.retry(m.key)}>
          <Icon name="alert" size={13} />
          {m.local?.error ?? "Not sent"} · Retry
        </button>
      )}
      {mine && status !== "failed" && endsGroup && (
        <span className="chat-meta">
          {status === "sending" ? (
            "Sending…"
          ) : (
            <>
              {time(m.ts)} · {status === "read" ? "Read" : status === "delivered" ? "Delivered" : "Sent"}
              {(status === "read" || status === "delivered") && <Icon name="checkDouble" size={14} className={status === "read" ? "is-read" : ""} />}
            </>
          )}
        </span>
      )}
      {!mine && endsGroup && (shown.state === "original" || shown.state === "available") && (
        <span className="chat-meta">{time(m.ts)}</span>
      )}
    </div>
  );
});

// --- one voice note ---------------------------------------------------------------

const VOICE_LINE: Partial<Record<ReturnType<typeof voiceDisplayFor>["state"], string>> = {
  transcribing: "Listening…",
  translating: "Translating…",
  voicing: "Making the translated voice…",
  silent: "No speech found in this voice note",
};

function VoiceRow({
  m,
  me,
  myLang,
  sender,
  startsGroup,
  endsGroup,
  chat,
}: {
  m: ChatMessage;
  me: string;
  myLang: string;
  sender: string;
  startsGroup: boolean;
  endsGroup: boolean;
  chat: ChatClient | null;
}) {
  const mine = m.from === me;
  const status = mine ? outgoingStatus(m) : null;
  const shown = voiceDisplayFor(m, me, myLang);
  const busy = VOICE_LINE[shown.state];
  return (
    <div className={`chat-row ${mine ? "chat-row-out" : "chat-row-in"}${startsGroup ? " is-first" : ""}${endsGroup ? " is-last" : ""}`}>
      {!mine && startsGroup && <span className="chat-sender">{sender}</span>}
      <div className="chat-bubble-wrap">
        <div className={`chat-bubble chat-bubble-voice${status === "failed" ? " is-failed" : ""}`}>
          <VoiceNote m={m} me={me} myLang={myLang} chat={chat} />
          {m.local?.status === "sending" && (
            <span className="voice-upload" style={{ transform: `scaleX(${m.local.progress ?? 0})` }} aria-hidden />
          )}
        </div>
      </div>

      {busy && (
        <span className="chat-meta">
          {shown.state !== "silent" && <span className="spinner spinner-sm" aria-hidden />}
          {busy}
        </span>
      )}
      {!mine && shown.state === "translated" && endsGroup && (
        <span className="chat-meta">
          <Icon name="languages" size={13} />
          Translated from {langName(m.lang)} · {time(m.ts)}
        </span>
      )}
      {!mine && shown.state === "textOnly" && (
        <span className="chat-meta">
          <Icon name="languages" size={13} />
          No {langName(myLang)} voice yet: translated text, original voice
        </span>
      )}
      {!mine && (shown.state === "failed" || shown.state === "speechFailed") && m.id && (
        <button type="button" className="chat-meta chat-meta-btn is-warn" onClick={() => chat?.translate(m.id!, myLang)}>
          <Icon name="retry" size={13} />
          {shown.state === "failed" ? "Couldn’t translate · Retry" : "Couldn’t make the translated voice · Retry"}
        </button>
      )}
      {!mine && m.voice?.expired && <span className="chat-meta">This recording is no longer available</span>}
      {!mine && endsGroup && (shown.state === "original" || shown.state === "available") && <span className="chat-meta">{time(m.ts)}</span>}

      {mine && status === "failed" && (
        <span className="chat-meta is-warn">
          <Icon name="alert" size={13} />
          {m.local?.error ?? "Not sent"}
          <button type="button" className="chat-meta-btn is-warn" onClick={() => chat?.retry(m.key)}>
            Retry
          </button>
          <button type="button" className="chat-meta-btn" onClick={() => chat?.discard(m.key)}>
            Delete
          </button>
        </span>
      )}
      {mine && status === "sending" && (
        <span className="chat-meta">Sending… {m.local?.progress ? `${Math.round(m.local.progress * 100)}%` : ""}</span>
      )}
      {mine && status !== "failed" && status !== "sending" && endsGroup && (
        <span className="chat-meta">
          {time(m.ts)} · {status === "read" ? "Read" : status === "delivered" ? "Delivered" : "Sent"}
          {(status === "read" || status === "delivered") && <Icon name="checkDouble" size={14} className={status === "read" ? "is-read" : ""} />}
        </span>
      )}
    </div>
  );
}

// --- composer ---------------------------------------------------------------------

function Composer({
  chat,
  myLang,
  disabled,
  holdMic,
}: {
  chat: ChatClient | null;
  myLang: string;
  disabled: boolean;
  holdMic: () => () => void;
}) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const micRelease = useRef<(() => void) | null>(null);
  const takeMic = useCallback(() => {
    stopVoice(); // one sound at a time
    micRelease.current ??= holdMic();
  }, [holdMic]);
  const giveMic = useCallback(() => {
    micRelease.current?.();
    micRelease.current = null;
  }, []);
  useEffect(() => giveMic, [giveMic]);
  const rec = useRecorder({ onStart: takeMic });
  const canRecord = Boolean(chat?.voiceSupported) && recordingSupported();

  // Grow with the text, up to about six lines.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [text, rec.status]);

  const sendVoice = useCallback(
    (r: Recording) => {
      chat?.sendVoice(r);
      giveMic();
    },
    [chat, giveMic],
  );

  if (rec.status === "recording") {
    return (
      <RecordingBar
        elapsed={rec.elapsed}
        level={rec.level}
        onCancel={() => {
          rec.cancel();
          giveMic();
        }}
        onStop={rec.stop}
        onSend={() => rec.stopAndSend(sendVoice)}
      />
    );
  }
  if (rec.status === "preview" && rec.preview) {
    const r = rec.preview;
    return (
      <PreviewBar
        rec={r}
        onDiscard={() => {
          rec.clearPreview();
          giveMic();
        }}
        onSend={() => {
          rec.clearPreview();
          sendVoice(r);
        }}
      />
    );
  }


  function send() {
    if (!chat || !text.trim()) return;
    chat.send(text);
    setText("");
    ref.current?.focus();
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter is a new line. Never send while an input method
    // (Indic or CJK keyboards) is still composing a character.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      send();
    }
  }

  const left = CHAT_MAX_CHARS - text.length;
  const lang = langName(myLang === NATIVE_LANG ? "" : myLang);
  const notice =
    rec.status === "denied"
      ? "Microphone access is blocked. Allow it in your browser’s site settings to record."
      : rec.status === "unsupported"
        ? "This browser can’t record voice notes."
        : rec.error;
  const showMic = canRecord && !text.trim();

  return (
    <>
    {notice && (
      <p className="chat-notice" role="alert">
        <Icon name="alert" size={15} />
        <span>{notice}</span>
        <button type="button" className="icon-btn-bare" onClick={rec.dismiss} aria-label="Dismiss">
          <Icon name="close" size={15} />
        </button>
      </p>
    )}
    <form
      className="chat-composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label className="sr-only" htmlFor="chat-input">
        Message
      </label>
      <textarea
        id="chat-input"
        ref={ref}
        rows={1}
        value={text}
        maxLength={CHAT_MAX_CHARS}
        placeholder={lang ? `Message in ${lang}` : "Message"}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value) chat?.typing();
        }}
        onKeyDown={onKey}
        disabled={disabled}
        enterKeyHint="send"
        autoComplete="off"
      />
      {left < 200 && (
        <span className={`chat-count${left < 0 ? " is-over" : ""}`} aria-live="polite">
          {left}
        </span>
      )}
      {showMic ? (
        <button
          type="button"
          className="chat-send chat-mic"
          disabled={disabled || rec.status === "starting"}
          onClick={() => void rec.start()}
          aria-label="Record a voice note"
        >
          {rec.status === "starting" ? <span className="spinner spinner-sm" aria-hidden /> : <Icon name="mic" size={20} strokeWidth={2.25} />}
        </button>
      ) : (
        <button type="submit" className="chat-send" disabled={disabled || !text.trim()} aria-label="Send message">
          <Icon name="sendUp" size={20} strokeWidth={2.25} />
        </button>
      )}
    </form>
    </>
  );
}
