"use client";

import { ENGINE_MODES, type EngineMode } from "@/lib/config";
import { ChevronDownIcon } from "./icons";
import { useDubashEngine } from "./useDubashEngine";

const LABELS: Record<EngineMode, string> = {
  auto: "Auto · Gemini + Bhashini",
  bhashini: "Bhashini",
  sarvam: "Sarvam",
};

const ENGINE_NAMES: Record<string, string> = {
  gemini: "Gemini",
  bhashini: "Bhashini",
  sarvam: "Sarvam",
};

export default function EnginePill() {
  const { agentReady, mode, missingKeys, setMode } = useDubashEngine();
  const missing = new Set(missingKeys);

  return (
    <div className="engine-wrap">
      {missingKeys.length > 0 && (
        <span className="key-note" title="Add these to backend/translator/.env.local">
          {missingKeys.map((k) => `${ENGINE_NAMES[k] ?? k} key not set`).join(" · ")}
        </span>
      )}
      <label className="lang-pill" title="Translation engine for everyone in this call">
        <span className="lang-pill-prefix">Engine</span>
        <span className="lang-pill-name">
          {agentReady ? LABELS[mode] : "Translator starting…"}
        </span>
        <span className="lang-pill-chevron" aria-hidden>
          <ChevronDownIcon />
        </span>
        <select
          className="lang-pill-select"
          value={mode}
          disabled={!agentReady}
          onChange={(e) => setMode(e.target.value as EngineMode)}
          aria-label="Translation engine"
        >
          {ENGINE_MODES.map((m) => (
            <option key={m} value={m} disabled={m !== "auto" && missing.has(m)}>
              {LABELS[m]}
              {m !== "auto" && missing.has(m) ? " (key not set)" : ""}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
