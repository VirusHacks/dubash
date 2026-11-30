"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
} from "@livekit/components-react";
import { ConnectionState, ParticipantKind, RoomEvent, Track } from "livekit-client";
import { PARTICIPANT_LANG_ATTR } from "@/lib/config";
import { useTranslationRouting } from "./useTranslationRouting";
import { useDubashEngine } from "./useDubashEngine";
import VideoGrid from "./VideoGrid";
import SelfView from "./SelfView";
import ControlBar from "./ControlBar";
import LanguagePill from "./LanguagePill";
import CallSettings from "./CallSettings";
import CaptionsSidebar from "./CaptionsSidebar";
import { Icon } from "@/components/Icon";
import { Toasts, copyText, useToasts } from "@/components/ui";

export default function InCall({
  initialLang,
  onLeave,
}: {
  initialLang: string;
  onLeave: () => void;
}) {
  const room = useRoomContext();
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const remotes = useRemoteParticipants();
  const connection = useConnectionState();
  const [lang, setLang] = useState(initialLang);
  const [captionsOpen, setCaptionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const engine = useDubashEngine();
  const toasts = useToasts();

  // Push the local lang into participant attributes so the agent + peers see
  // it. setAttributes is silently dropped before the room is connected, so we
  // both fire on `lang` change and re-fire when the connection becomes ready.
  useEffect(() => {
    if (!localParticipant || !room) return;
    const apply = () => {
      if (room.state === ConnectionState.Connected) {
        localParticipant.setAttributes({ [PARTICIPANT_LANG_ATTR]: lang });
      }
    };
    apply();
    room.on(RoomEvent.Connected, apply);
    return () => {
      room.off(RoomEvent.Connected, apply);
    };
  }, [room, localParticipant, lang]);

  useTranslationRouting(lang);

  const humanRemotes = useMemo(
    () => remotes.filter((p) => p.kind !== ParticipantKind.AGENT),
    [remotes],
  );
  const peerLangs = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const p of humanRemotes) {
      map.set(p.identity, p.attributes?.[PARTICIPANT_LANG_ATTR]);
    }
    return map;
  }, [humanRemotes]);

  // "Meenakshi joined" / "left" toasts.
  const { show } = toasts;
  const seen = useRef(new Map<string, string>());
  useEffect(() => {
    const now = new Map(humanRemotes.map((p) => [p.identity, p.name || "Someone"]));
    for (const [id, name] of now) if (!seen.current.has(id)) show(`${name} joined`, "user");
    for (const [id, name] of seen.current) if (!now.has(id)) show(`${name} left the call`, "user");
    seen.current = now;
  }, [humanRemotes, show]);

  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/call?room=${encodeURIComponent(room.name)}`
      : "";

  async function copyInvite() {
    if (await copyText(inviteUrl)) toasts.show("Invite link copied");
  }

  const alone = humanRemotes.length === 0;
  const cameraOn = !!cameraTrack && cameraTrack.source === Track.Source.Camera && !cameraTrack.isMuted;
  const people = humanRemotes.length + 1;

  return (
    <div className="call" data-captions={captionsOpen ? "open" : "closed"}>
      <div className="call-stage">
        {alone ? (
          <Waiting inviteUrl={inviteUrl} cameraOn={cameraOn} onCopy={copyInvite} />
        ) : (
          <VideoGrid participants={humanRemotes} myLang={lang} />
        )}
        <SelfView variant={alone ? "stage" : "pip"} />

        <header className="call-top">
          <div className="call-top-left">
            <div className="chip-glass call-brand" style={{ borderRadius: 999 }}>
              <span className="wordmark-glyph" aria-hidden>
                <Icon name="audio" size={16} strokeWidth={2.25} />
              </span>
              <span className="call-brand-text">
                <strong>{alone ? "Waiting room" : `${people} in this call`}</strong>
                <span>
                  {engine.agentReady ? "Live translation on" : "Translator starting…"}
                </span>
              </span>
            </div>
          </div>
          <div className="call-top-right">
            <LanguagePill value={lang} onChange={setLang} />
          </div>
        </header>

        {connection === ConnectionState.Reconnecting && (
          <div className="call-banner" role="status">
            <span className="spinner spinner-sm" aria-hidden />
            Reconnecting… your call will resume
          </div>
        )}

        <ControlBar
          onLeave={onLeave}
          onInvite={copyInvite}
          captionsOpen={captionsOpen}
          onToggleCaptions={() => setCaptionsOpen((v) => !v)}
          onSettings={() => setSettingsOpen(true)}
          settingsWarning={engine.missingKeys.length > 0}
        />
      </div>

      {/* Captions: a side column on desktop (pushes the call), a sheet on phones. */}
      <CaptionsSidebar
        open={captionsOpen}
        onClose={() => setCaptionsOpen(false)}
        myLang={lang}
        peerLangs={peerLangs}
      />

      <CallSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} engine={engine} />
      <Toasts items={toasts.items} />
    </div>
  );
}

function Waiting({
  inviteUrl,
  cameraOn,
  onCopy,
}: {
  inviteUrl: string;
  cameraOn: boolean;
  onCopy: () => void;
}) {
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <section className="waiting" data-camera={cameraOn ? "on" : "off"} aria-labelledby="waiting-title">
      <div className="waiting-card">
        <span className="t-label">
          <span className="live-dot" aria-hidden />
          You’re in the call
        </span>
        <h1 id="waiting-title">Waiting for others</h1>
        <p>Share the link. Translation starts by itself when someone joins in a different language.</p>
        <div className="invite-card">
          <span className="invite-card-url">{inviteUrl.replace(/^https?:\/\//, "")}</span>
          <button type="button" className="btn btn-mint btn-sm" onClick={onCopy}>
            <Icon name="copy" size={16} />
            Copy link
          </button>
        </div>
        {canShare && (
          <div className="invite-actions">
            <button
              type="button"
              className="btn btn-glass btn-sm"
              onClick={() =>
                navigator.share({ title: "Join my Dubash call", text: "Let’s talk, you in your language and me in mine.", url: inviteUrl }).catch(() => {})
              }
            >
              <Icon name="share" size={16} />
              Share invite
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
