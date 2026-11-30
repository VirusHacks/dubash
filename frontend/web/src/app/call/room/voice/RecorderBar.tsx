"use client";

/**
 * The composer while recording (live waveform + timer, cancel / stop / send)
 * and while previewing (play it back, discard or send).
 */
import { useEffect, useRef, useState } from "react";
import { clock, fitWaveform, VOICE_MAX_MS, type Recording } from "@/lib/chat/client";
import { Icon } from "@/components/Icon";

const LIVE_BARS = 40;

export function RecordingBar({
  elapsed,
  level,
  onCancel,
  onStop,
  onSend,
}: {
  elapsed: number;
  level: () => number;
  onCancel: () => void;
  onStop: () => void;
  onSend: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);

  // Draw on a canvas each frame: the live waveform never touches React state.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    const bars: number[] = Array(LIVE_BARS).fill(0);
    let raf = 0;
    let last = 0;
    const color = getComputedStyle(c).color;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 70) return;
      last = t;
      bars.shift();
      bars.push(level());
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== w * dpr) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.fillStyle = color;
      const step = w / LIVE_BARS;
      bars.forEach((v, i) => {
        const bh = Math.max(3, v * h);
        g.beginPath();
        g.roundRect(i * step + step * 0.25, (h - bh) / 2, step * 0.5, bh, 2);
        g.fill();
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [level]);

  // Keyboard: Escape discards, Enter sends.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
      else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        onSend();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, onSend]);

  const nearLimit = VOICE_MAX_MS - elapsed < 10_000;
  return (
    <div className="chat-composer rec" role="group" aria-label="Recording a voice note">
      <button type="button" className="rec-btn" onClick={onCancel} aria-label="Discard recording">
        <Icon name="trash" size={19} />
      </button>
      <div className="rec-field">
        <span className="rec-dot" aria-hidden />
        <span className={`rec-time${nearLimit ? " is-warn" : ""}`} aria-live="off">
          {clock(elapsed)}
        </span>
        <canvas ref={canvas} className="rec-live" aria-hidden />
        <button type="button" className="rec-stop" onClick={onStop} aria-label="Stop and listen before sending">
          <Icon name="stop" size={14} strokeWidth={2.5} />
        </button>
      </div>
      <button type="button" className="chat-send" onClick={onSend} aria-label="Send voice note">
        <Icon name="sendUp" size={20} strokeWidth={2.25} />
      </button>
      <span className="sr-only" role="status">
        Recording. Press Escape to discard or Enter to send.
      </span>
    </div>
  );
}

export function PreviewBar({ rec, onDiscard, onSend }: { rec: Recording; onDiscard: () => void; onSend: () => void }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [url] = useState(() => URL.createObjectURL(new Blob([rec.bytes as BlobPart], { type: rec.mime })));
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const bars = fitWaveform(rec.waveform, 32);
  const progress = rec.durationMs ? pos / rec.durationMs : 0;

  return (
    <div className="chat-composer rec" role="group" aria-label="Voice note ready to send">
      <button type="button" className="rec-btn" onClick={onDiscard} aria-label="Discard recording">
        <Icon name="trash" size={19} />
      </button>
      <div className="rec-field is-preview">
        <button
          type="button"
          className="voice-play is-small"
          onClick={() => (playing ? audio.current?.pause() : audio.current?.play())}
          aria-label={playing ? "Pause preview" : "Play your recording"}
        >
          <Icon name={playing ? "pause" : "play"} size={15} strokeWidth={2.25} />
        </button>
        <div className="voice-wave is-static" aria-hidden>
          {bars.map((v, i) => (
            <i key={i} className={i / bars.length < progress ? "is-played" : undefined} style={{ height: `${Math.max(12, v)}%` }} />
          ))}
        </div>
        <span className="rec-time">{clock(playing || pos ? pos : rec.durationMs)}</span>
        <audio
          ref={audio}
          src={url}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPos(0)}
          onTimeUpdate={(e) => setPos(e.currentTarget.currentTime * 1000)}
        />
      </div>
      <button type="button" className="chat-send" onClick={onSend} aria-label="Send voice note" autoFocus>
        <Icon name="sendUp" size={20} strokeWidth={2.25} />
      </button>
    </div>
  );
}
