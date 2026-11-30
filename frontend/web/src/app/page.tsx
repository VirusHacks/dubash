/* eslint-disable @next/next/no-img-element -- static export serves pre-optimised WebP files */
import "./landing.css";
import StartCall from "./_components/StartCall";
import Nav from "./_landing/Nav";
import Motion from "./_landing/Motion";
import HeroWave from "./_landing/HeroWave";
import LanguageExplorer from "./_landing/LanguageExplorer";
import {
  IMPACT,
  LANGUAGE_WORD,
  LINE_EN,
  LINE_TA,
  REPLY_EN,
  REPLY_TA,
  SHOWCASE,
  STEPS,
  TRUST,
} from "./_landing/content";
import { INDIAN_LANGUAGES } from "@/lib/languages";
import { Icon, type IconName } from "@/components/Icon";
import { Wordmark } from "@/components/ui";

const APK_URL = process.env.NEXT_PUBLIC_APK_URL;
const SCRIPTS = INDIAN_LANGUAGES.filter((l) => l.code !== "en");

/** Words wrapped for the masked line reveal. */
function Lines({ lines, as: Tag = "h2", className = "" }: { lines: React.ReactNode[]; as?: "h1" | "h2" | "p"; className?: string }) {
  return (
    <Tag className={className} data-lines>
      {lines.map((l, i) => (
        <span className="lp-line" key={i}>
          <span>{l}</span>
        </span>
      ))}
    </Tag>
  );
}

function AppCta({ dark }: { dark?: boolean }) {
  return APK_URL ? (
    <a className={`btn btn-lg ${dark ? "btn-glass" : "btn-outline"}`} href={APK_URL}>
      <Icon name="download" size={20} />
      Get the Android app
    </a>
  ) : (
    <span className={`lp-soon ${dark ? "on-dark" : ""}`}>
      <Icon name="smartphone" size={18} />
      Android app: coming soon
    </span>
  );
}

function Phone({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div className={`lp-phone ${className}`}>
      <img src={src} alt={alt} loading="lazy" decoding="async" width={412} height={915} />
    </div>
  );
}

export default function Home() {
  return (
    <div className="lp" id="top">
      {/* Hide the hero until the intro runs (removed by Motion; CSS fallback after 2.5 s). */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "try{if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('lp-intro')}catch(e){}",
        }}
      />
      <a className="skip-link" href="#story">
        Skip to content
      </a>
      <Nav apkUrl={APK_URL} />
      <Motion />

      {/* 1 ─ Hero ─────────────────────────────────────────────────────── */}
      <section className="lp-hero on-dark" aria-labelledby="hero-title">
        <div className="lp-hero-media">
          <img
            src="/images/hero.webp"
            srcSet="/images/hero-sm.webp 1280w, /images/hero.webp 1672w"
            sizes="100vw"
            alt=""
            fetchPriority="high"
            decoding="async"
          />
        </div>
        <div className="lp-hero-content">
          <p className="lp-hero-meta t-label">Live-dubbed calls for India · 22 Indian languages</p>
          <Lines
            as="h1"
            className="lp-hero-title"
            lines={["Your voice.", <em key="t">Their language.</em>]}
          />
          <p className="lp-hero-sub">
            Call anyone in India. You speak your language, they hear theirs, in a natural voice, with captions and
            a summary of what you agreed.
          </p>
          <div className="lp-hero-ctas">
            <StartCall className="btn btn-lg btn-mint" />
            <AppCta dark />
          </div>
        </div>
        <HeroWave className="lp-hero-wave" />
        <div className="lp-ticker" aria-label="The word “language” in ten Indian scripts">
          <div className="lp-ticker-track">
            {[0, 1].map((k) => (
              <div className="lp-ticker-set" key={k} aria-hidden={k === 1}>
                {LANGUAGE_WORD.map((w) => (
                  <span key={w.lang} lang={w.lang}>
                    {w.text}
                    <small>{w.name}</small>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2 ─ The language barrier ─────────────────────────────────────── */}
      <section className="lp-barrier on-dark" id="story" aria-labelledby="barrier-title">
        <div className="lp-stage">
          <figure className="lp-barrier-before">
            <img src="/images/problem-before.webp" alt="Aarav at Meenakshi’s door, holding up a translator app; both look frustrated" loading="lazy" decoding="async" />
            <figcaption className="lp-barrier-tag">Before</figcaption>
          </figure>
          <div className="lp-frags" aria-hidden>
            <span className="lp-frag" lang="ta" style={{ left: "52%", top: "22%" }}>டெபாசிட்</span>
            <span className="lp-frag" style={{ left: "8%", top: "22%" }}>Sorry, I didn’t…</span>
            <span className="lp-frag" lang="ta" style={{ left: "44%", top: "52%" }}>இரண்டு மாத வாடகை</span>
            <span className="lp-frag" style={{ left: "62%", top: "40%" }}>one more time?</span>
            <span className="lp-frag" lang="ta" style={{ left: "36%", top: "14%" }}>புரியுதா?</span>
            <span className="lp-frag" style={{ left: "70%", top: "70%" }}>₹ … how much?</span>
          </div>
          <figure className="lp-barrier-after">
            <img src="/images/problem-after.webp" alt="The same doorway: Aarav and Meenakshi laughing together" loading="lazy" decoding="async" />
            <figcaption className="lp-barrier-tag lp-barrier-tag-live">
              <span className="live-dot" aria-hidden /> With Dubash
            </figcaption>
          </figure>
          <div className="lp-barrier-copy lp-barrier-copy-a">
            <span className="t-label">The language barrier</span>
            <h2 id="barrier-title" className="lp-h2">
              Aarav just moved to Chennai. Meenakshi owns the flat. She speaks Tamil. He doesn’t.
            </h2>
            <p>
              So they do what everyone does: type into a translator, turn the screen around, and wait. The rent,
              the deposit, the move-in date. Every sentence takes three tries.
            </p>
          </div>
          <div className="lp-barrier-copy lp-barrier-copy-b">
            <span className="t-label">With Dubash</span>
            <p className="lp-h2">They just talk. Each hears the other in their own language.</p>
          </div>
        </div>
      </section>

      {/* 3 ─ The translation moment ───────────────────────────────────── */}
      <section className="lp-translate on-dark" aria-labelledby="translate-title">
        <div className="lp-stage">
          <img className="lp-translate-wave" src="/images/waveform.webp" alt="" loading="lazy" decoding="async" />
          <img className="lp-translate-face lp-translate-face-l" src="/images/aarav-profile.webp" alt="" loading="lazy" decoding="async" />
          <img className="lp-translate-face lp-translate-face-r" src="/images/meena-profile.webp" alt="" loading="lazy" decoding="async" />
          <span className="lp-translate-plane" aria-hidden />
          <div className="lp-translate-head">
            <span className="t-label">The translation moment</span>
            <h2 id="translate-title" className="lp-h2">
              Speech goes in as English and comes out as Tamil, in a voice.
            </h2>
          </div>
          <div className="lp-translate-pair">
            <div className="lp-speaker">
              <span className="lp-speaker-who">
                <span className="avatar avatar-dark" aria-hidden style={{ "--avatar-size": "40px" } as React.CSSProperties}>A</span>
                Aarav says · English
              </span>
              <p className="lp-tw lp-tw-en" lang="en">
                {LINE_EN.split(" ").map((w, i) => (
                  <span key={i}>{w} </span>
                ))}
              </p>
            </div>
            <div className="lp-speaker lp-speaker-right">
              <span className="lp-speaker-who">
                Meenakshi hears · தமிழ்
                <span className="avatar avatar-dark" aria-hidden style={{ "--avatar-size": "40px" } as React.CSSProperties}>M</span>
              </span>
              <p className="lp-tw lp-tw-ta" lang="ta">
                {LINE_TA.split(" ").map((w, i) => (
                  <span key={i}>{w} </span>
                ))}
              </p>
            </div>
          </div>
          <p className="lp-translate-note">
            With Gemini Live, the Tamil starts while Aarav is still talking. Languages served by Bhashini or Sarvam
            are spoken after each pause.
            <small>Illustration. Real delay depends on the engine and the network.</small>
          </p>
        </div>
      </section>

      {/* 4 ─ How Dubash works ─────────────────────────────────────────── */}
      <section className="lp-how" id="how" aria-labelledby="how-title" data-step="0">
        <div className="lp-stage">
          <div className="lp-how-copy">
            <span className="t-label">How Dubash works</span>
            <h2 id="how-title" className="lp-h2">
              Six steps. Most people only notice two.
            </h2>
            <ol className="lp-steps">
              {STEPS.map((s, i) => (
                <li className="lp-step" key={s.n} data-i={i}>
                  <span className="lp-step-n">{s.n}</span>
                  <div>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                  </div>
                  <Phone src={s.shot} alt={s.alt} className="lp-step-phone" />
                </li>
              ))}
            </ol>
          </div>
          <div className="lp-how-device" aria-hidden>
            <div className="lp-phone lp-phone-lg">
              {STEPS.map((s, i) => (
                <img key={s.n} src={s.shot} alt="" data-i={i} loading="lazy" decoding="async" width={412} height={915} />
              ))}
            </div>
            <div className="lp-how-progress">
              <span />
            </div>
          </div>
        </div>
      </section>

      {/* 5 ─ Product showcase ─────────────────────────────────────────── */}
      <section className="lp-showcase on-dark" aria-labelledby="showcase-title">
        <div className="lp-stage">
          <div className="lp-showcase-row">
            <div className="lp-showcase-intro">
              <span className="t-label">The product</span>
              <h2 id="showcase-title" className="lp-h2">
                Calm screens for the calls that matter.
              </h2>
              <p>The Android app and the browser call share one design: the same type, colours and controls.</p>
            </div>
            {SHOWCASE.map((s) => (
              <figure className={`lp-show lp-show-${s.kind}`} key={s.title}>
                {s.kind === "laptop" ? (
                  <div className="lp-laptop">
                    <div className="lp-laptop-screen">
                      <img src={s.src} alt={`${s.title}: ${s.body}`} loading="lazy" decoding="async" />
                    </div>
                    <div className="lp-laptop-base" />
                  </div>
                ) : (
                  <Phone src={s.src} alt={`${s.title}: ${s.body}`} />
                )}
                <figcaption>
                  <strong>{s.title}</strong>
                  {s.body}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 6 ─ Multilingual India ──────────────────────────────────────── */}
      <section className="lp-scripts" id="languages" aria-labelledby="languages-title">
        <div className="lp-marquee" aria-hidden>
          {[0, 1].map((r) => (
            <div className="lp-marquee-row" key={r}>
              {[...SCRIPTS, ...SCRIPTS].slice(r * 11, r * 11 + 30).map((l, i) => (
                <span key={`${l.code}-${i}`} lang={l.code}>
                  {l.nativeName}
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="lp-wrap lp-scripts-inner">
          <div className="lp-scripts-head">
            <span className="t-label">Multilingual India</span>
            <Lines lines={["Every Indian language,", "in its own script."]} className="lp-h2 lp-h2-xl" />
            <p data-rise>
              All 22 scheduled languages. Gemini Live dubs the major ones as you speak; Bhashini, the Government of
              India’s language platform, covers the rest, from Bodo and Santali to Dogri and Maithili. Sarvam is there
              for Hinglish and Tanglish.
            </p>
          </div>
          <LanguageExplorer />
        </div>
      </section>

      {/* 7 ─ Real-world impact ───────────────────────────────────────── */}
      <section className="lp-impact" aria-labelledby="impact-title">
        <div className="lp-wrap">
          <div className="lp-impact-head">
            <span className="t-label">Made for the calls that matter</span>
            <Lines lines={["Money, health and work.", "In every language."]} className="lp-h2 lp-h2-xl" />
            <p data-rise>
              Millions of people in India live and work far from the language they grew up with. The calls that go
              wrong are the ones about rent, wages, medicine and family.
            </p>
          </div>
          <div className="lp-impact-grid">
            {IMPACT.map((c, i) => (
              <figure className="lp-impact-card" key={c.who} data-i={i}>
                <div className="lp-impact-media">
                  <img src={c.src} alt="" loading="lazy" decoding="async" />
                </div>
                <figcaption>
                  <span className="lp-impact-who">{c.who}</span>
                  <span className="lp-impact-line">{c.line}</span>
                  <span className="lp-impact-place">{c.place}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 8 ─ Trust and privacy ──────────────────────────────────────── */}
      <section className="lp-trust" id="privacy" aria-labelledby="trust-title">
        <div className="lp-wrap lp-trust-inner">
          <div className="lp-trust-head">
            <span className="t-label">Trust and privacy</span>
            <h2 id="trust-title" className="lp-h2" data-rise>
              What happens to your call, in plain words.
            </h2>
          </div>
          <ul className="lp-trust-list">
            {TRUST.map((t) => (
              <li key={t.title} data-rise>
                <span className="lp-trust-icon">
                  <Icon name={t.icon as IconName} size={22} />
                </span>
                <h3>{t.title}</h3>
                <p>{t.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 9 ─ Closing ───────────────────────────────────────────────── */}
      <section className="lp-closing on-dark" aria-labelledby="closing-title">
        <div className="lp-stage">
          <div className="lp-closing-frame">
            <img src="/images/closing.webp" alt="Aarav and Meenakshi, each at home, smiling at the same call" loading="lazy" decoding="async" />
          </div>
          <div className="lp-closing-copy">
            <Lines as="h2" lines={["Different languages.", <em key="o">One human connection.</em>]} className="lp-closing-title" />
            <div className="lp-closing-ctas">
              <StartCall className="btn btn-lg btn-mint" label="Start a call now" />
              <AppCta dark />
            </div>
            <p className="lp-closing-quote" lang="ta">
              “{REPLY_TA}” <span lang="en">“{REPLY_EN}”</span>
            </p>
          </div>
        </div>
      </section>

      <footer className="lp-footer on-dark">
        <div className="lp-wrap lp-footer-inner">
          <Wordmark dark />
          <p>Your voice. Their language.</p>
          <nav aria-label="Footer">
            <a href="#how">How it works</a>
            <a href="#languages">Languages</a>
            <a href="#privacy">Privacy</a>
            <a href="/call">Start a call</a>
          </nav>
          <p className="lp-footer-note">Calls aren’t recorded. Built for the Scaler × Wispr Flow hackathon.</p>
        </div>
      </footer>
    </div>
  );
}
