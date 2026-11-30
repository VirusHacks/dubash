"use client";

import { ENGINE_MODES, type EngineMode } from "@/lib/config";
import { Dialog } from "@/components/ui";
import { Icon } from "@/components/Icon";
import type { useDubashEngine } from "./useDubashEngine";

const ENGINES: Record<EngineMode, { title: string; body: string }> = {
  auto: {
    title: "Auto",
    body: "Gemini Live for the languages it supports, Bhashini for the rest.",
  },
  bhashini: {
    title: "Bhashini",
    body: "Government of India pipeline. Translates after each pause.",
  },
  sarvam: {
    title: "Sarvam",
    body: "Strongest on Hinglish and Tanglish. Translates after each pause.",
  },
};

const ENGINE_NAMES: Record<string, string> = { gemini: "Gemini", bhashini: "Bhashini", sarvam: "Sarvam" };

/**
 * Technical controls, kept out of the call's main view: the room-wide
 * translation engine (was the "Engine" pill in the header).
 */
export default function CallSettings({
  open,
  onClose,
  engine,
  onInvite,
}: {
  open: boolean;
  onClose: () => void;
  engine: ReturnType<typeof useDubashEngine>;
  onInvite: () => void;
}) {
  const { agentReady, mode, missingKeys, setMode } = engine;
  const missing = new Set(missingKeys);

  return (
    <Dialog open={open} onClose={onClose} title="Call settings" subtitle="Applies to everyone in this call." dark>
      <section className="settings-section">
        <span className="t-label">Invite</span>
        <button type="button" className="btn btn-glass btn-block" onClick={onInvite}>
          <Icon name="link" size={18} />
          Copy invite link
        </button>
      </section>

      <section className="settings-section">
        <span className="t-label">Translation engine</span>
        {!agentReady && (
          <p className="message message-info" style={{ marginBottom: 10 }}>
            <span className="spinner spinner-sm" aria-hidden />
            Translator starting… you can choose once it has joined.
          </p>
        )}
        <div className="engine-list" role="radiogroup" aria-label="Translation engine">
          {ENGINE_MODES.map((m) => {
            const unavailable = m !== "auto" && missing.has(m);
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                className="engine-option"
                disabled={!agentReady || unavailable}
                onClick={() => setMode(m)}
              >
                <span>
                  <strong>{ENGINES[m].title}</strong>
                  <span>{unavailable ? "Key not set on the translator." : ENGINES[m].body}</span>
                </span>
                <span className="engine-radio" aria-hidden />
              </button>
            );
          })}
        </div>
        {missingKeys.length > 0 && (
          <p className="message message-warning" style={{ marginTop: 12 }} title="Add these to backend/translator/.env.local">
            <Icon name="alert" size={16} />
            {missingKeys.map((k) => `${ENGINE_NAMES[k] ?? k} key not set`).join(" · ")}
          </p>
        )}
        <p className="settings-note">
          Bhashini and Sarvam speak after a short pause. If no engine has a voice for a language, you still get
          captions.
        </p>
      </section>
    </Dialog>
  );
}
