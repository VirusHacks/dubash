"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import { Track } from "livekit-client";
import { Avatar } from "@/components/ui";

type Corner = "tl" | "tr" | "bl" | "br";
const ORDER: Corner[] = ["tr", "br", "bl", "tl"];

/**
 * Your own camera. While you're alone it fills the stage (a waiting-room
 * preview); once someone joins it becomes a picture-in-picture you can drag to
 * any corner (it snaps), or move with the keyboard.
 */
export default function SelfView({ variant = "pip" }: { variant?: "pip" | "stage" }) {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [corner, setCorner] = useState<Corner>("tr");
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);

  const track = cameraTrack?.track;
  const cameraOn = !!track && cameraTrack?.source === Track.Source.Camera && !cameraTrack.isMuted;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (cameraOn && track) {
      track.attach(video);
      return () => {
        track.detach(video);
      };
    }
    video.srcObject = null;
  }, [cameraOn, track]);

  const displayName = localParticipant?.name || "You";
  const pip = variant === "pip";

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!pip) return;
    start.current = { px: e.clientX, py: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    const x = e.clientX - start.current.px;
    const y = e.clientY - start.current.py;
    if (!start.current.moved && Math.hypot(x, y) < 6) return;
    start.current.moved = true;
    setDrag({ x, y });
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const s = start.current;
    start.current = null;
    setDrag(null);
    if (!s?.moved) return;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    // Snap to the corner nearest to where the preview's centre was dropped.
    const r = boxRef.current?.getBoundingClientRect();
    const host = boxRef.current?.parentElement?.getBoundingClientRect();
    if (!r || !host) return;
    const cx = r.left + r.width / 2 - host.left;
    const cy = r.top + r.height / 2 - host.top;
    const v = cy < host.height / 2 ? "t" : "b";
    const h = cx < host.width / 2 ? "l" : "r";
    setCorner(`${v}${h}` as Corner);
    e.preventDefault();
  }

  return (
    <div
      ref={boxRef}
      className="self-view"
      data-variant={variant}
      data-corner={corner}
      data-camera={cameraOn ? "on" : "off"}
      data-dragging={drag ? "true" : "false"}
      style={drag ? { transform: `translate(${drag.x}px, ${drag.y}px)` } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        start.current = null;
        setDrag(null);
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="self-view-video"
        style={{ display: cameraOn ? "block" : "none" }}
      />
      {!cameraOn && (
        <div className="self-view-empty">
          <Avatar name={displayName} dark />
          <span>Camera off</span>
        </div>
      )}
      {pip && (
        <button
          type="button"
          className="self-view-move"
          aria-label="Move your preview"
          onClick={() => {
            // A drag ends with a click on this button; only a real tap moves it.
            if (justDragged.current) {
              justDragged.current = false;
              return;
            }
            setCorner((c) => ORDER[(ORDER.indexOf(c) + 1) % ORDER.length]);
          }}
        />
      )}
    </div>
  );
}
