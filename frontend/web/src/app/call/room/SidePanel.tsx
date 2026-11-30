"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  useRemoteParticipants,
  useTextStream,
} from "@livekit/components-react";
import { getLanguageByCode } from "@/lib/languages";
import { Icon } from "@/components/Icon";
import { Avatar } from "@/components/ui";

export type PanelTab = "chat" | "captions";

const TRANSLATION_TOPIC = "lk.translation";

/**
 * The call's side panel: Chat and Captions as two tabs of one column, so they
 * never overlap the call or each other. A column beside the video on desktop;
 * on phones chat is a full-screen view with a way back to the call, captions a
 * sheet above the controls. Both tabs stay mounted, so neither loses state.
 */
export default function SidePanel({
  open,
  tab,
  onTab,
  onClose,
  myLang,
  peerLangs,
  unread,
  chat,
}: {
  open: boolean;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onClose: () => void;
  myLang: string;
  peerLangs: Map<string, string | undefined>;
  unread: number;
  chat: ReactNode;
}) {
  const { textStreams } = useTextStream(TRANSLATION_TOPIC);
  const remotes = useRemoteParticipants();
  const bodyRef = useRef<HTMLDivElement | null>(null);

  // Map identity -> display name
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of remotes) {
      map.set(p.identity, p.name || p.identity);
    }
    return map;
  }, [remotes]);

  // Each TextStream is one append from the agent. Group chunks into one entry
  // per *utterance*: append chunks from the same speaker into the entry that's
  // currently "open" for that speaker, and seal it when the agent sends a
  // `final="true"` boundary marker (one is emitted on every Gemini
  // `turnComplete`). The next non-final chunk from the same speaker then
  // starts a fresh entry — one utterance per line.
  const entries = useMemo(() => {
    const matching = textStreams
      .filter((s) => s.streamInfo.attributes?.target_lang === myLang)
      .sort((a, b) => a.streamInfo.timestamp - b.streamInfo.timestamp);

    type Entry = {
      key: string;
      sourceIdentity: string;
      text: string;
      sourceLang: string | undefined;
    };
    const out: Entry[] = [];
    const openIdxBySource = new Map<string, number>();

    for (const s of matching) {
      const source =
        s.streamInfo.attributes?.source_identity ?? s.participantInfo.identity;
      const isFinal = s.streamInfo.attributes?.final === "true";
      const text = s.text.trim();

      // Final markers carry empty text from the agent, but defensively flush
      // any text into the open entry before sealing the utterance.
      if (isFinal) {
        if (text) {
          const idx = openIdxBySource.get(source);
          if (idx !== undefined) {
            out[idx].text = `${out[idx].text} ${text}`.trim();
          } else {
            out.push({
              key: s.streamInfo.id,
              sourceIdentity: source,
              text,
              sourceLang: peerLangs.get(source),
            });
          }
        }
        openIdxBySource.delete(source);
        continue;
      }

      if (!text) continue;

      const openIdx = openIdxBySource.get(source);
      if (openIdx !== undefined) {
        out[openIdx].text = `${out[openIdx].text} ${text}`.trim();
      } else {
        out.push({
          key: s.streamInfo.id,
          sourceIdentity: source,
          text,
          sourceLang: peerLangs.get(source),
        });
        openIdxBySource.set(source, out.length - 1);
      }
    }
    return out;
  }, [textStreams, myLang, peerLangs]);

  // Auto-scroll on new entries.
  useEffect(() => {
    if (!open || tab !== "captions" || !bodyRef.current) return;
    bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [entries, open, tab]);

  const myLangInfo = getLanguageByCode(myLang);
  const langName = (code: string | undefined) => (code ? (getLanguageByCode(code)?.name ?? code) : undefined);

  const peers = [...peerLangs.entries()];
  const first = peers[0];
  const firstName = first ? (names.get(first[0]) ?? "Guest") : "";

  return (
    <aside
      className="captions"
      data-tab={tab}
      aria-hidden={!open}
      aria-label={tab === "chat" ? "Chat" : "Live captions"}
      inert={!open}
    >
      {/* Inner has a fixed width so the outer can animate its width without the
          content reflowing along the way. */}
      <div className="captions-inner">
        <div className="captions-panel">
          <div className="side-head">
            <button type="button" className="side-back" onClick={onClose} aria-label="Back to the call">
              <Icon name="chevronLeft" size={22} />
              <span>Call</span>
            </button>
            <div className="side-tabs" role="tablist" aria-label="Side panel">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "chat"}
                className="side-tab"
                onClick={() => onTab("chat")}
              >
                <Icon name="chat" size={16} />
                Chat
                {unread > 0 && tab !== "chat" && <span className="side-badge">{unread > 9 ? "9+" : unread}</span>}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "captions"}
                className="side-tab"
                onClick={() => onTab("captions")}
              >
                <Icon name="captions" size={16} />
                Captions
              </button>
            </div>
            <button type="button" className="icon-btn icon-btn-glass side-close" onClick={onClose} aria-label={tab === "chat" ? "Close chat" : "Close captions"}>
              <Icon name="close" size={18} />
            </button>
          </div>

          {tab === "chat" && first && (
            <div className="side-peer">
              <Avatar name={firstName} dark size={36} />
              <div>
                <strong>{peers.length === 1 ? firstName : `${peers.length} people`}</strong>
                <span>
                  {peers.length === 1 && first[1] ? `Speaks ${langName(first[1])} · ` : ""}
                  {myLang === "none" ? "you read originals" : `you read ${langName(myLang)}`}
                </span>
              </div>
            </div>
          )}

          <div className="side-body" hidden={tab !== "chat"} role="tabpanel" aria-label="Chat">
            {chat}
          </div>

          <div
            ref={bodyRef}
            className="captions-body"
            hidden={tab !== "captions"}
            role="tabpanel"
            aria-label="Live captions"
            aria-live="polite"
            aria-relevant="additions text"
          >
            <p className="captions-sub t-caption">
              {myLangInfo ? `Spoken words, translated into ${myLangInfo.name}` : "Spoken words, as translated for you"}
            </p>
            {entries.length === 0 ? (
              <div className="captions-empty">
                <Icon name="captions" size={28} />
                <p>Captions appear here as people speak, already in {myLangInfo?.name ?? "your language"}.</p>
              </div>
            ) : (
              entries.map((entry) => (
                <div className="captions-entry" key={entry.key}>
                  <div className="captions-speaker">
                    <span>{names.get(entry.sourceIdentity) ?? entry.sourceIdentity}</span>
                    {entry.sourceLang && (
                      <span className="captions-speaker-lang">
                        {langName(entry.sourceLang)} → {langName(myLang)}
                      </span>
                    )}
                  </div>
                  <p className="captions-text" lang={myLang}>
                    {entry.text}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
