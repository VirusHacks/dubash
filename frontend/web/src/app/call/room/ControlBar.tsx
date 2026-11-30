"use client";

import { useConnectionState, useLocalParticipant, useRoomContext } from "@livekit/components-react";
import { ConnectionState, Track } from "livekit-client";
import { Icon, type IconName } from "@/components/Icon";

/**
 * Floating glass dock, same order as the Android call screen:
 * mic · camera · captions · invite · settings | leave.
 */
export default function ControlBar({
  onLeave,
  onInvite,
  captionsOpen,
  onToggleCaptions,
  onSettings,
  settingsWarning,
  chatOpen,
  onToggleChat,
  unread,
}: {
  onLeave: () => void;
  onInvite: () => void;
  captionsOpen: boolean;
  onToggleCaptions: () => void;
  onSettings: () => void;
  settingsWarning?: boolean;
  chatOpen: boolean;
  onToggleChat: () => void;
  unread: number;
}) {
  const { localParticipant, microphoneTrack, cameraTrack } = useLocalParticipant();
  const room = useRoomContext();
  // Toggling a device before the room has connected silently does nothing, so
  // mic and camera wait for the connection (a pre-existing race, now visible).
  const ready = useConnectionState() === ConnectionState.Connected;

  const micOn = !!microphoneTrack && !microphoneTrack.isMuted;
  const camOn = !!cameraTrack && cameraTrack.source === Track.Source.Camera && !cameraTrack.isMuted;

  async function toggleMic() {
    await localParticipant.setMicrophoneEnabled(!micOn);
  }
  async function toggleCam() {
    await localParticipant.setCameraEnabled(!camOn);
  }
  async function leave() {
    await room.disconnect();
    onLeave();
  }

  return (
    <nav className="dock" aria-label="Call controls">
      <Ctrl
        icon={micOn ? "mic" : "micOff"}
        label={micOn ? "Mute microphone" : "Unmute microphone"}
        tip={micOn ? "Mute" : "Unmute"}
        state={micOn ? "on" : "off"}
        pressed={micOn}
        disabled={!ready}
        onClick={toggleMic}
      />
      <Ctrl
        icon={camOn ? "video" : "videoOff"}
        label={camOn ? "Turn camera off" : "Turn camera on"}
        tip={camOn ? "Camera off" : "Camera on"}
        state={camOn ? "on" : "off"}
        pressed={camOn}
        disabled={!ready}
        onClick={toggleCam}
      />
      <Ctrl
        icon="captions"
        label={captionsOpen ? "Hide captions" : "Show captions"}
        tip="Captions"
        state={captionsOpen ? "on-accent" : "on"}
        pressed={captionsOpen}
        onClick={onToggleCaptions}
      />
      <Ctrl
        icon="chat"
        label={unread && !chatOpen ? `Chat, ${unread} unread` : "Chat"}
        tip="Chat"
        state={chatOpen ? "on-accent" : "on"}
        pressed={chatOpen}
        badge={chatOpen ? 0 : unread}
        onClick={onToggleChat}
      />
      <Ctrl icon="link" label="Copy invite link" tip="Invite" className="ctrl-invite" onClick={onInvite} />
      <Ctrl
        icon="settings"
        label={settingsWarning ? "Call settings (some engine keys are missing)" : "Call settings"}
        tip="Settings"
        warn={settingsWarning}
        onClick={onSettings}
      />
      <span className="dock-sep" aria-hidden />
      <button type="button" className="ctrl ctrl-leave" onClick={leave} aria-label="Leave the call">
        <Icon name="phoneEnd" size={22} />
        <span className="ctrl-leave-text">Leave</span>
      </button>
    </nav>
  );
}

function Ctrl({
  icon,
  label,
  tip,
  state = "on",
  pressed,
  warn,
  disabled,
  badge,
  className = "",
  onClick,
}: {
  icon: IconName;
  label: string;
  tip: string;
  state?: "on" | "off" | "on-accent";
  pressed?: boolean;
  warn?: boolean;
  disabled?: boolean;
  badge?: number;
  className?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`ctrl${warn ? " icon-dot" : ""} ${className}`}
      data-state={state}
      data-tip={tip}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={22} />
      {badge ? (
        <span className="ctrl-badge" aria-hidden>
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
    </button>
  );
}
