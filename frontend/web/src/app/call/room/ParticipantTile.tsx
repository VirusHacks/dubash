"use client";

import { useEffect, useRef, useState } from "react";
import { useIsSpeaking, useParticipantAttributes } from "@livekit/components-react";
import { Track, type RemoteParticipant } from "livekit-client";
import { NATIVE_LANG, PARTICIPANT_LANG_ATTR } from "@/lib/config";
import { getLanguageByCode } from "@/lib/languages";
import { Avatar } from "@/components/ui";
import { Icon } from "@/components/Icon";

export default function ParticipantTile({
  participant,
  myLang,
  solo,
}: {
  participant: RemoteParticipant;
  myLang: string;
  solo?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const isSpeaking = useIsSpeaking(participant);
  const { attributes } = useParticipantAttributes({ participant });
  const speakerLang = attributes?.[PARTICIPANT_LANG_ATTR];
  const langInfo = speakerLang ? getLanguageByCode(speakerLang) : undefined;
  const myLangInfo = getLanguageByCode(myLang);

  // True iff we should be hearing their voice via the agent's translator
  // track right now — i.e., we want translation AND their lang differs.
  const needsTranslation = myLang !== NATIVE_LANG && !!speakerLang && speakerLang !== myLang;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const sync = () => {
      let cam = false;
      let mic = false;
      for (const pub of participant.videoTrackPublications.values()) {
        if (pub.source === Track.Source.Camera && pub.track && !pub.isMuted) {
          pub.track.attach(video);
          cam = true;
        }
      }
      for (const pub of participant.audioTrackPublications.values()) {
        if (pub.source === Track.Source.Microphone && !pub.isMuted) {
          mic = true;
        }
      }
      if (!cam) video.srcObject = null;
      setCameraOn(cam);
      setMicOn(mic);
    };

    sync();
    participant.on("trackSubscribed", sync);
    participant.on("trackUnsubscribed", sync);
    participant.on("trackPublished", sync);
    participant.on("trackUnpublished", sync);
    participant.on("trackMuted", sync);
    participant.on("trackUnmuted", sync);
    return () => {
      participant.off("trackSubscribed", sync);
      participant.off("trackUnsubscribed", sync);
      participant.off("trackPublished", sync);
      participant.off("trackUnpublished", sync);
      participant.off("trackMuted", sync);
      participant.off("trackUnmuted", sync);
      for (const pub of participant.videoTrackPublications.values()) {
        if (pub.track) pub.track.detach(video);
      }
    };
  }, [participant]);

  const displayName = participant.name || participant.identity;
  const speaking = isSpeaking && micOn;
  const langLine = langInfo
    ? needsTranslation
      ? `${langInfo.name} → ${myLangInfo?.name ?? myLang}`
      : `Speaks ${langInfo.name}`
    : null;

  return (
    <div
      className={`tile${speaking ? " tile-speaking" : ""}`}
      aria-label={`${displayName}${langLine ? `, ${langLine}` : ""}${micOn ? "" : ", microphone off"}${cameraOn ? "" : ", camera off"}`}
      role="group"
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="tile-video"
        style={{ display: cameraOn ? "block" : "none" }}
      />
      {!cameraOn && (
        <div className="tile-placeholder">
          <Avatar name={displayName} dark size={solo ? 140 : 96} />
          <span className="tile-placeholder-note">
            <Icon name="videoOff" size={16} />
            {displayName.split(" ")[0]}’s camera is off
          </span>
        </div>
      )}

      <div className="tile-name">
        {!micOn && <Icon name="micOff" size={16} className="tile-mic-off" />}
        {speaking && <span className="live-dot" aria-hidden />}
        <span className="tile-name-text">{displayName}</span>
        {langLine && <span className="tile-lang">· {langLine}</span>}
      </div>
    </div>
  );
}
