"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import LanguagePicker, { LanguageTrigger } from "@/components/LanguagePicker";
import { Icon } from "@/components/Icon";
import { Toasts, Wordmark, copyText, useToasts } from "@/components/ui";

const STORAGE_KEY_NAME = "lt.displayName";
const STORAGE_KEY_LANG = "lt.lang";

// This screen only renders on the client (it sits under a Suspense boundary that
// reads the URL), so reading sessionStorage during the first render is safe.
function saved(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export default function PreFlight({ id }: { id: string }) {
  const router = useRouter();

  // Restore last-used name + language so returning users skip retyping.
  const [displayName, setDisplayName] = useState(() => saved(STORAGE_KEY_NAME) ?? "");
  const [lang, setLang] = useState<string>(() => saved(STORAGE_KEY_LANG) ?? "en");
  const [picking, setPicking] = useState(false);
  const [triedEmpty, setTriedEmpty] = useState(false);
  const [joining, setJoining] = useState(false);
  const toasts = useToasts();

  const nameMissing = !displayName.trim();

  function handleJoin(e?: FormEvent) {
    e?.preventDefault();
    if (nameMissing) {
      setTriedEmpty(true);
      document.getElementById("display-name")?.focus();
      return;
    }
    window.sessionStorage.setItem(STORAGE_KEY_NAME, displayName.trim());
    window.sessionStorage.setItem(STORAGE_KEY_LANG, lang);
    setJoining(true);
    router.push(`/call/room?room=${encodeURIComponent(id)}`);
  }

  async function copyInviteLink() {
    const url = `${window.location.origin}/call?room=${encodeURIComponent(id)}`;
    if (await copyText(url)) toasts.show("Invite link copied");
  }

  return (
    <div className="join">
      <aside className="join-visual on-dark" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- static export: plain img */}
        <img src="/images/join.webp" alt="" />
        <div className="join-visual-inner">
          <Link href="/" tabIndex={-1}>
            <Wordmark dark />
          </Link>
          <div className="join-quote">
            <h2>
              Speak your language.
              <br />
              <em>They hear theirs.</em>
            </h2>
            <p>Dubash translates the call live, in a natural voice, with captions on screen.</p>
          </div>
        </div>
      </aside>

      <main className="join-panel">
        <div className="join-top">
          <Link href="/" aria-label="Dubash home">
            <Wordmark />
          </Link>
          <button type="button" className="btn btn-outline btn-sm" onClick={copyInviteLink}>
            <Icon name="link" size={16} />
            Copy invite link
          </button>
        </div>

        <form className="join-form" onSubmit={handleJoin} noValidate>
          <header>
            <span className="t-label">Dubash call</span>
            <h1 className="t-title1">Join the call</h1>
            <p className="t-muted">Pick your language. You’ll speak it, and you’ll hear everyone else in it.</p>
          </header>

          <div className="join-fields">
            <div className="field">
              <label className="field-label" htmlFor="display-name">
                Your name
              </label>
              <input
                id="display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Priya"
                autoFocus
                autoComplete="given-name"
                className="input"
                maxLength={40}
                aria-invalid={triedEmpty && nameMissing}
                aria-describedby="name-hint"
              />
              {triedEmpty && nameMissing ? (
                <p id="name-hint" className="message message-danger" role="alert">
                  <Icon name="alert" size={16} />
                  Add your name so the other person knows who’s joining.
                </p>
              ) : (
                <p id="name-hint" className="field-hint">
                  Shown to everyone in the call.
                </p>
              )}
            </div>

            <div className="field">
              <span className="field-label" id="lang-label">
                Your language
              </span>
              <LanguageTrigger value={lang} onOpen={() => setPicking(true)} />
              <p className="field-hint">You speak it, and everyone else is dubbed into it.</p>
            </div>
          </div>

          <div className="join-actions">
            <button className="btn btn-lg btn-block" type="submit" id="join-btn" disabled={joining}>
              {joining ? <span className="spinner spinner-sm" aria-hidden /> : <Icon name="arrowRight" size={20} />}
              {joining ? "Joining…" : "Join the call"}
            </button>
            <p className="join-note">
              <Icon name="shield" size={16} />
              Camera and mic stay off until you turn them on.
            </p>
          </div>
        </form>
      </main>

      <LanguagePicker
        open={picking}
        onClose={() => setPicking(false)}
        value={lang}
        onChange={setLang}
        title="Your language"
        subtitle="You speak it and hear everyone in it."
      />
      <Toasts items={toasts.items} />
    </div>
  );
}
