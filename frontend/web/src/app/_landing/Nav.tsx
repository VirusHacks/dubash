"use client";

import { useEffect, useState } from "react";
import StartCall from "../_components/StartCall";
import { Wordmark } from "@/components/ui";
import { Icon } from "@/components/Icon";

const LINKS = [
  { href: "#story", label: "Story" },
  { href: "#how", label: "How it works" },
  { href: "#languages", label: "Languages" },
  { href: "#privacy", label: "Privacy" },
];

/** Transparent over the dark hero; turns into an ivory glass bar once you scroll. */
export default function Nav({ apkUrl }: { apkUrl?: string }) {
  // "clear" over the hero, then light or dark glass matching the section below the bar.
  const [theme, setTheme] = useState<"clear" | "light" | "dark">("clear");
  const [open, setOpen] = useState(false);
  const solid = theme === "light";

  useEffect(() => {
    const on = () => {
      if (window.scrollY < window.innerHeight * 0.72) return setTheme("clear");
      const under = document.elementsFromPoint(window.innerWidth / 2, 72).find((el) => el.closest("section, footer"));
      setTheme(under?.closest("section, footer")?.classList.contains("on-dark") ? "dark" : "light");
    };
    const first = requestAnimationFrame(on);
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener("scroll", on);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  return (
    <header className={`lp-nav${solid ? " is-solid" : ""}${theme === "dark" ? " is-dark" : ""}${open ? " is-open" : ""}`}>
      <div className="lp-nav-inner">
        <a href="#top" className="lp-nav-brand" aria-label="Dubash, back to top">
          <Wordmark dark={!solid && !open} />
        </a>
        <nav className="lp-nav-links" aria-label="Sections">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="lp-nav-actions">
          {apkUrl && (
            <a className={`btn btn-sm ${solid ? "btn-outline" : "btn-glass"} lp-nav-apk`} href={apkUrl}>
              <Icon name="download" size={16} />
              Android app
            </a>
          )}
          <StartCall className={`btn btn-sm ${solid ? "" : "btn-on-dark"}`} />
          <button
            type="button"
            className={`icon-btn lp-nav-menu ${solid || open ? "" : "icon-btn-glass"}`}
            aria-expanded={open}
            aria-controls="lp-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? "close" : "more"} size={20} />
          </button>
        </div>
      </div>
      <div id="lp-menu" className="lp-menu" hidden={!open}>
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} onClick={() => setOpen(false)}>
            {l.label}
            <Icon name="arrowRight" size={20} />
          </a>
        ))}
        {apkUrl && (
          <a href={apkUrl} onClick={() => setOpen(false)}>
            Get the Android app
            <Icon name="download" size={20} />
          </a>
        )}
      </div>
    </header>
  );
}
