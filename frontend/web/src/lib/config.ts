/**
 * Shared frontend constants. Mirrors the agent's `backend/translator/src/config.py`
 * where relevant; keep them in sync if you change either.
 */

// Hard cap on participants per room. The token route also embeds this into
// RoomConfiguration.maxParticipants so the server enforces it.
export const MAX_PARTICIPANTS = 8;

// Sentinel meaning "no translation, native passthrough."
export const NATIVE_LANG = "none";

// Participant attribute carrying each participant's chosen language.
export const PARTICIPANT_LANG_ATTR = "lang";

// --- Dubash translation engines (mirror backend/translator/src/config.py) ---

export const ENGINE_MODES = ["auto", "bhashini", "sarvam"] as const;
export type EngineMode = (typeof ENGINE_MODES)[number];

// Set by a participant to switch the room's engine; republished by the agent
// with the effective value, alongside the engines whose API keys are missing.
export const ENGINE_ATTR = "dubash.engine";
export const MISSING_KEYS_ATTR = "dubash.missing_keys";
