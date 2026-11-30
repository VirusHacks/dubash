import Image from "next/image";
import Greeting from "./_components/Greeting";
import StartCall from "./_components/StartCall";
import { INDIAN_LANGUAGES } from "@/lib/languages";

const APK_URL = process.env.NEXT_PUBLIC_APK_URL;

const STEPS = [
  { title: "Choose your language", body: "Any of India’s 22 languages, or English. That’s what you speak, and what you’ll hear." },
  { title: "Call or share a link", body: "Ring someone on the Dubash app, or send a link. It opens in their browser, nothing to install." },
  { title: "Talk the way you always do", body: "Each of you hears the other in your own language, in a natural voice, with captions on screen." },
];

const USES = ["Your landlord", "A clinic or doctor", "Wages and joining dates", "Buyers and suppliers", "Family far away", "Government offices"];

export default function Home() {
  const languages = INDIAN_LANGUAGES.filter((l) => l.code !== "en");

  return (
    <div className="lp">
      <nav className="lp-nav">
        <div className="lp-wrap lp-nav-inner">
          <a className="lp-brand" href="#">
            <Image src="/dubash-icon.png" alt="" width={32} height={32} />
            Dubash
          </a>
          <div className="lp-links">
            <a href="#how">How it works</a>
            <a href="#languages">Languages</a>
            <a href="#app">Android app</a>
            <StartCall className="btn btn-dark" />
          </div>
        </div>
      </nav>

      <header className="lp-wrap lp-hero">
        <div>
          <Greeting />
          <h1>Call anyone in India. You speak your language, they hear theirs.</h1>
          <p>
            Dubash translates your calls live, in a natural voice, across all 22 Indian languages. Captions on
            screen, and a summary of what you agreed when you hang up.
          </p>
          <div className="lp-ctas">
            <StartCall />
            <a className="btn btn-soft" href={APK_URL ?? "#app"}>
              Get the Android app
            </a>
          </div>
        </div>

        {/* What a Dubash call looks like */}
        <div className="lp-call" role="img" aria-label="A Dubash call: you speak English, Lakshmi hears Tamil">
          <div className="lp-call-top">
            <div className="lp-avatar" aria-hidden>L</div>
            <div className="lp-call-name">Lakshmi</div>
            <div className="lp-call-meta">04:12 · Landlord, Chennai</div>
            <div className="lp-pill">Speaks Tamil · you hear English</div>
          </div>
          <div className="lp-bubbles">
            <div className="lp-bubble me"><small>You said</small>Can the deposit come down a little?</div>
            <div className="lp-bubble them"><small>Lakshmi heard</small>டெபாசிட்டைக் கொஞ்சம் குறைக்க முடியுமா?</div>
            <div className="lp-bubble them"><small>Lakshmi said</small>சரி, இருபதாயிரம் ரூபாய் போதும்.</div>
            <div className="lp-bubble me"><small>You heard</small>Okay, twenty thousand rupees is enough.</div>
          </div>
          <div className="lp-controls" aria-hidden>
            <span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" /></svg>
            </span>
            <span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11" /><rect x="2" y="6" width="14" height="12" rx="2" /></svg>
            </span>
            <span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 5 6 9H2v6h4l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /></svg>
            </span>
            <span className="end">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.996.996 0 0 1 0-1.41C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9Z" /></svg>
            </span>
          </div>
        </div>
      </header>

      <section className="lp-section" id="languages">
        <div className="lp-wrap">
          <h2>Every Indian language, in its own script.</h2>
          <p>
            Gemini Live handles the major languages with simultaneous dubbing. Bhashini, the Government of
            India’s language platform, covers the rest, from Bodo and Santali to Dogri and Maithili. Sarvam is
            there for Hinglish and Tanglish.
          </p>
          <div className="lp-scripts">
            {languages.map((l) => (
              <div className="lp-script" key={l.code}>
                <b lang={l.code}>{l.nativeName}</b>
                <span>{l.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section" id="how">
        <div className="lp-wrap">
          <h2>No interpreter. No typing into a translator.</h2>
          <div className="lp-steps">
            {STEPS.map((s) => (
              <div className="lp-step" key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section">
        <div className="lp-wrap">
          <h2>One app for every conversation.</h2>
          <div className="lp-modes">
            <div className="lp-mode">
              <div className="lp-mode-art" style={{ background: "#3046C5", color: "#fff" }}>A ⇄ अ</div>
              <h3>Voice and video calls</h3>
              <p>Rings like a normal call, even when the app is closed. Each of you hears the other in your own language.</p>
            </div>
            <div className="lp-mode">
              <div className="lp-mode-art lp-split" aria-hidden>
                <span className="lp-split-top">வணக்கம்</span>
                <span className="lp-split-bottom">नमस्ते</span>
              </div>
              <h3>Interpreter, in person</h3>
              <p>At a clinic counter or the landlord’s door: put the phone between you, tap your side, and talk.</p>
            </div>
            <div className="lp-mode">
              <div className="lp-mode-art" style={{ background: "#fff", color: "#101828", fontSize: 18, fontWeight: 600, justifyItems: "start", padding: "0 28px", textAlign: "left" }}>
                <span>
                  Rent ₹15,000 a month<br />
                  Deposit ₹20,000<br />
                  Move in 1 December
                </span>
              </div>
              <h3>What you agreed</h3>
              <p>Hang up and both of you get a short summary in your own language, ready to share on WhatsApp.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-section">
        <div className="lp-wrap">
          <h2>Made for the calls that matter.</h2>
          <p>
            450 million people in India live away from where they grew up. The calls that go wrong are about
            money, health and work.
          </p>
          <div className="lp-uses">
            {USES.map((u) => (
              <span key={u}>{u}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section" id="app">
        <div className="lp-wrap">
          <div className="lp-get">
            <div>
              <h2>Start a call now, or get the app.</h2>
              <p>
                The browser call works on any phone or laptop. The Android app adds ringing, your contacts, the
                interpreter and call summaries.
              </p>
            </div>
            <div className="lp-ctas">
              <StartCall />
              {APK_URL ? (
                <a className="btn btn-soft" href={APK_URL}>
                  Download for Android
                </a>
              ) : (
                <span className="btn btn-soft" aria-disabled>
                  Android app: coming soon
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="lp-wrap lp-footer">
        <span>Dubash. Your voice, their language.</span>
        <span>Calls aren’t recorded. Built for the Scaler × Wispr Flow hackathon.</span>
      </footer>
    </div>
  );
}
