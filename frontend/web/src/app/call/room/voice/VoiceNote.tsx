"use client";

/**
 * A voice note inside a chat bubble: play/pause, a seekable waveform measured
 * from the audio, time, speed, original/translated voice and the transcript.
 * Readers hear the translated voice first (clearly marked as an AI voice);
 * the speaker's own recording is one tap away.
 */
import { memo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clock, fitWaveform, voiceDisplayFor, type ChatClient, type ChatMessage } from "@/lib/chat/client";
import { getLanguageByCode } from "@/lib/languages";
import { Icon } from "@/components/Icon";
import { cycleSpeed, pauseVoice, playVoice, seekVoice, useSpeed, useVoiceState } from "./player";

const BARS = 36;
const langName = (code?: string | null) => (code ? (getLanguageByCode(code)?.name ?? code) : "");

export const VoiceNote = memo(function VoiceNote({
  m,
  me,
  myLang,
  chat,
}: {
  m: ChatMessage;
  me: string;
  myLang: string;
  chat: ChatClient | null;
}) {
  const mine = m.from === me;
  const shown = voiceDisplayFor(m, me, myLang);
  // The reader can switch between the translated and the original voice.
  const [variantChoice, setVariant] = useState<string | null>(null);
  const variant = variantChoice && (variantChoice === "original" || variantChoice === shown.alternate || variantChoice === shown.play) ? variantChoice : shown.play;
  const [showTranscript, setShowTranscript] = useState(false);
  const [showOriginalText, setShowOriginalText] = useState(false);

  const isTranslated = variant !== "original";
  const meta = isTranslated && shown.translatedAudio ? shown.translatedAudio : m.voice;
  const duration = meta?.durationMs ?? 0;
  const waveform = fitWaveform(meta?.waveform ?? [], BARS);
  const key = `${m.key}|${variant}`;
  const p = useVoiceState(key);
  const speed = useSpeed();
  const playing = p?.status === "playing";
  const loading = p?.status === "loading";
  const position = p ? p.positionMs : 0;
  const total = p?.durationMs || duration;
  const progress = total ? Math.min(1, position / total) : 0;
  const canPlay = Boolean(m.id && chat && !m.voice?.expired);

  function toggle(startAt?: number) {
    if (!canPlay || !m.id) return;
    if (playing && startAt === undefined) return pauseVoice();
    const id = m.id;
    void playVoice(key, () => chat!.fetchAudio(id, variant), duration, startAt ?? (p?.status === "paused" ? position : 0));
  }

  function seekTo(fraction: number) {
    const ms = Math.max(0, Math.min(1, fraction)) * total;
    if (!seekVoice(key, ms)) toggle(ms);
  }

  function onPointer(e: PointerEvent<HTMLDivElement>) {
    if (e.type === "pointermove" && e.buttons !== 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    seekTo((e.clientX - r.left) / r.width);
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" ? 5000 : e.key === "ArrowLeft" ? -5000 : 0;
    if (step) {
      e.preventDefault();
      if (!seekVoice(key, Math.max(0, Math.min(total, position + step)))) toggle(Math.max(0, step));
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      toggle();
    }
  }

  const transcript = showOriginalText && shown.altTranscript ? shown.altTranscript : shown.transcript;
  const label = isTranslated ? `Voice note, translated into ${langName(variant)}` : mine ? "Your voice note" : "Voice note";

  return (
    <div className={`voice${mine ? " is-mine" : ""}`}>
      <div className="voice-player">
        <button
          type="button"
          className="voice-play"
          onClick={() => toggle()}
          disabled={!canPlay}
          aria-label={playing ? `Pause ${label}` : `Play ${label}, ${clock(duration)}`}
        >
          {loading ? <span className="spinner spinner-sm" aria-hidden /> : <Icon name={playing ? "pause" : "play"} size={18} strokeWidth={2.25} />}
        </button>
        <div
          className="voice-wave"
          role="slider"
          tabIndex={canPlay ? 0 : -1}
          aria-label={`${label} position`}
          aria-valuemin={0}
          aria-valuemax={Math.round(total / 1000)}
          aria-valuenow={Math.round(position / 1000)}
          aria-valuetext={`${clock(position)} of ${clock(total)}`}
          onPointerDown={canPlay ? onPointer : undefined}
          onPointerMove={canPlay ? onPointer : undefined}
          onKeyDown={onKey}
        >
          {waveform.map((v, i) => (
            <i key={i} className={i / BARS < progress ? "is-played" : undefined} style={{ height: `${Math.max(12, v)}%` }} />
          ))}
        </div>
        <span className="voice-time">{clock(p && p.status !== "idle" ? position : duration)}</span>
        {(playing || p?.status === "paused") && (
          <button type="button" className="voice-speed" onClick={cycleSpeed} aria-label={`Playback speed ${speed} times`}>
            {speed}×
          </button>
        )}
      </div>

      {p?.status === "error" && <p className="voice-note-line is-warn">{p.error}</p>}

      {(shown.alternate || (variantChoice === "original" && shown.translatedAudio)) && (
        <div className="voice-tags">
          <span className="voice-tag">
            <Icon name={isTranslated ? "audio" : "mic"} size={12} />
            {isTranslated ? `AI voice · ${langName(variant)}` : `Original · ${langName(m.lang)}`}
          </span>
          <button
            type="button"
            className="voice-switch"
            onClick={() => {
              pauseVoice();
              setVariant(isTranslated ? "original" : shown.translatedAudio ? myLang : "original");
            }}
          >
            {isTranslated ? "Play original" : "Play translation"}
          </button>
        </div>
      )}

      {transcript && (
        <button
          type="button"
          className={`voice-transcript${showTranscript ? " is-open" : ""}`}
          lang={showOriginalText ? (m.lang ?? undefined) : shown.altTranscript ? myLang : (m.lang ?? undefined)}
          onClick={() => setShowTranscript((v) => !v)}
          aria-expanded={showTranscript}
        >
          {transcript}
        </button>
      )}
      {transcript && showTranscript && shown.altTranscript && (
        <button type="button" className="voice-switch voice-text-toggle" onClick={() => setShowOriginalText((v) => !v)}>
          {showOriginalText ? "Show translation" : `Show original ${langName(m.lang)}`}
        </button>
      )}
    </div>
  );
});
