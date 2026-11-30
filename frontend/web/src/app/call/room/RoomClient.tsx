"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LiveKitRoom, RoomAudioRenderer, StartAudio } from "@livekit/components-react";
import InCall from "./InCall";
import { Icon } from "@/components/Icon";

const STORAGE_KEY_NAME = "lt.displayName";
const STORAGE_KEY_LANG = "lt.lang";

interface TokenResponse {
  token: string;
  serverUrl: string;
}

// Client-only (rendered under a Suspense boundary that reads the URL).
function saved(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export default function RoomClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Same identity for this call for the life of the tab: a reload rejoins as the
  // same participant, so chat history comes back. sessionStorage is per tab, so
  // a second tab is still a second participant.
  const [identity] = useState(() => {
    const key = `lt.identity.${sessionId}`;
    const existing = saved(key);
    if (existing) return existing;
    const fresh =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? `peer-${crypto.randomUUID().slice(0, 8)}`
        : `peer-${Math.random().toString(36).slice(2, 10)}`;
    try {
      window.sessionStorage.setItem(key, fresh);
    } catch {
      // storage blocked: fall back to a fresh identity each load
    }
    return fresh;
  });
  // Name + lang chosen on the pre-call screen.
  const [displayName] = useState(() => saved(STORAGE_KEY_NAME) ?? "");
  const [initialLang] = useState(() => saved(STORAGE_KEY_LANG) ?? "");

  // Missing either: send the user back to the pre-call screen to pick.
  useEffect(() => {
    if (!displayName || !initialLang) router.replace(`/call?room=${encodeURIComponent(sessionId)}`);
  }, [displayName, initialLang, router, sessionId]);

  // Mint a LiveKit token.
  useEffect(() => {
    if (!displayName || !initialLang) return;
    // Static deploys mint tokens on the call API (NEXT_PUBLIC_TOKEN_URL); the
    // Next.js server (Docker) uses its own /api/token route.
    const tokenUrl = process.env.NEXT_PUBLIC_TOKEN_URL || "/api/token";
    const url = `${tokenUrl}?room=${encodeURIComponent(
      sessionId,
    )}&identity=${encodeURIComponent(identity)}&name=${encodeURIComponent(displayName)}`;
    fetch(url)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `Token request failed (${res.status})`);
        }
        return res.json() as Promise<TokenResponse>;
      })
      .then((data) => {
        setToken(data.token);
        setServerUrl(data.serverUrl);
      })
      .catch((err) => setError(err.message));
  }, [sessionId, identity, displayName, initialLang]);

  function handleLeave() {
    router.push("/");
  }

  if (error) {
    return (
      <main className="status-screen on-dark">
        <div className="status-card" role="alert">
          <div className="status-glyph">
            <Icon name="offline" size={30} />
          </div>
          <h1 className="t-title2">Couldn’t join the call</h1>
          <p className="t-secondary">{error}</p>
          <p className="t-secondary">Check your connection and try again. The link stays valid.</p>
          <div className="status-actions">
            <button className="btn btn-on-dark" onClick={() => window.location.reload()}>
              <Icon name="retry" size={18} />
              Try again
            </button>
            <button className="btn btn-glass" onClick={() => router.push("/")}>
              Back to home
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!token || !serverUrl) {
    return (
      <main className="status-screen on-dark" aria-busy="true">
        <div className="status-card" role="status">
          <div className="status-glyph status-glyph-pulse">
            <Icon name="audio" size={30} />
          </div>
          <h1 className="t-title3">Connecting you to the call…</h1>
          <p className="t-secondary">Getting the translator ready.</p>
          <span className="status-code">Room {sessionId.slice(0, 8)}</span>
        </div>
      </main>
    );
  }

  return (
    <LiveKitRoom
      token={token}
      serverUrl={serverUrl}
      // Camera + mic default OFF (grill Q12); user opts in via the control bar.
      video={false}
      audio={false}
      connect={true}
      onDisconnected={handleLeave}
      style={{ height: "100dvh", background: "var(--c-pine)" }}
    >
      <InCall initialLang={initialLang} onLeave={handleLeave} />
      <RoomAudioRenderer />
      {/* Browsers block audio playback until a user gesture. A listener whose
          mic stays off never triggers that gesture, so inbound translation
          audio would silently never play. StartAudio renders only while
          playback is blocked and calls room.startAudio() on click. */}
      <StartAudio label="Tap to hear the translation" className="start-audio" />
    </LiveKitRoom>
  );
}
