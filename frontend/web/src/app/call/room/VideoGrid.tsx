"use client";

import { useMemo } from "react";
import type { RemoteParticipant } from "livekit-client";
import ParticipantTile from "./ParticipantTile";

export default function VideoGrid({
  participants,
  myLang,
}: {
  participants: RemoteParticipant[];
  myLang: string;
}) {
  const cols = useMemo(() => columnsFor(participants.length), [participants.length]);
  const style = { "--cols": cols.wide, "--cols-narrow": cols.narrow } as React.CSSProperties;

  return (
    <div
      className="tile-grid"
      data-count={participants.length}
      style={style}
    >
      {participants.map((p) => (
        <ParticipantTile key={p.identity} participant={p} myLang={myLang} solo={participants.length === 1} />
      ))}
    </div>
  );
}

/**
 * One person fills the stage edge to edge (FaceTime). Two sit side by side on
 * wide screens and stack on phones; more form a grid. The room caps at 8.
 */
function columnsFor(n: number): { wide: number; narrow: number } {
  if (n <= 1) return { wide: 1, narrow: 1 };
  if (n <= 4) return { wide: 2, narrow: n <= 3 ? 1 : 2 };
  return { wide: 3, narrow: 2 };
}
