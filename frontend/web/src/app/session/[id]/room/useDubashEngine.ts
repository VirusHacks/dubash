"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocalParticipant, useRoomContext } from "@livekit/components-react";
import { ParticipantKind, RoomEvent, type Room } from "livekit-client";
import {
  ENGINE_ATTR,
  ENGINE_MODES,
  MISSING_KEYS_ATTR,
  type EngineMode,
} from "@/lib/config";

function readAgentStatus(room: Room): { mode: EngineMode; missingKeys: string[] } | null {
  for (const p of room.remoteParticipants.values()) {
    if (p.kind !== ParticipantKind.AGENT) continue;
    const raw = p.attributes?.[ENGINE_ATTR];
    const mode = (ENGINE_MODES as readonly string[]).includes(raw ?? "")
      ? (raw as EngineMode)
      : "auto";
    const missing = (p.attributes?.[MISSING_KEYS_ATTR] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return { mode, missingKeys: missing };
  }
  return null;
}

/**
 * Room-wide translation engine. The agent owns the effective mode (last writer
 * wins) and republishes it on its own attributes; we only write our
 * `dubash.engine` attribute when the user actually changes it, so joining a
 * call never resets someone else's choice.
 */
export function useDubashEngine() {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const [status, setStatus] = useState(() => readAgentStatus(room));

  useEffect(() => {
    const update = () => setStatus(readAgentStatus(room));
    update();
    const events = [
      RoomEvent.ParticipantAttributesChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
    ] as const;
    for (const e of events) room.on(e, update);
    return () => {
      for (const e of events) room.off(e, update);
    };
  }, [room]);

  const setMode = useCallback(
    (mode: EngineMode) => {
      setStatus((s) => (s ? { ...s, mode } : s)); // optimistic until agent echoes
      localParticipant.setAttributes({ [ENGINE_ATTR]: mode }).catch(() => {});
    },
    [localParticipant],
  );

  return {
    agentReady: status !== null,
    mode: status?.mode ?? "auto",
    missingKeys: status?.missingKeys ?? [],
    setMode,
  };
}
