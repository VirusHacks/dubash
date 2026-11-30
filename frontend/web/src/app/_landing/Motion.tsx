"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

/**
 * Scroll choreography for the landing page. Progressive enhancement: the page
 * is complete and readable without this (no JS, reduced motion). When motion
 * is allowed we add `lp-motion` to the root, which turns the story sections
 * into tall tracks with a sticky stage (the pinning is plain CSS `position:
 * sticky`), and scrub GSAP timelines against each track. Lenis smooths the
 * wheel and drives ScrollTrigger from one ticker. Only this route loads it.
 */
export default function Motion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".lp");
    if (!root) return;
    // Set by the inline script in page.tsx to hide the hero until the intro runs.
    const html = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      html.classList.remove("lp-intro");
      return;
    }

    gsap.registerPlugin(ScrollTrigger);
    root.classList.add("lp-motion");

    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // In-page links glide instead of jumping.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href")!;
      const el = id.length > 1 ? document.querySelector<HTMLElement>(id) : null;
      if (!el) return;
      e.preventDefault();
      lenis.scrollTo(el, { offset: -8, duration: 1.4 });
      history.replaceState(null, "", id);
    };
    document.addEventListener("click", onClick);

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      // ---- masked line reveals -------------------------------------------
      gsap.utils.toArray<HTMLElement>("[data-lines]").forEach((block) => {
        const spans = block.querySelectorAll(".lp-line > span");
        if (block.closest(".lp-hero, .lp-closing")) return; // these have their own timelines
        gsap.from(spans, {
          yPercent: 115,
          duration: 1.1,
          ease: "expo.out",
          stagger: 0.08,
          scrollTrigger: { trigger: block, start: "top 85%", once: true },
        });
      });
      gsap.utils.toArray<HTMLElement>("[data-rise]").forEach((el) => {
        gsap.from(el, {
          y: 40,
          opacity: 0,
          duration: 1.1,
          ease: "expo.out",
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        });
      });

      // ---- 1 hero -------------------------------------------------------------
      html.classList.remove("lp-intro");
      const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
      intro
        .from(".lp-hero-media img", { scale: 1.18, duration: 2.4, ease: "power3.out" }, 0)
        .from(".lp-hero .lp-line > span", { yPercent: 115, duration: 1.3, stagger: 0.1 }, 0.25)
        .from(".lp-hero-sub, .lp-hero-ctas, .lp-hero-meta", { y: 24, opacity: 0, duration: 1.1, stagger: 0.08 }, 0.7)
        .from(".lp-hero-wave", { opacity: 0, duration: 2 }, 0.9);
      gsap.to(".lp-hero-media", {
        yPercent: 18,
        scale: 1.06,
        ease: "none",
        scrollTrigger: { trigger: ".lp-hero", start: "top top", end: "bottom top", scrub: true },
      });
      gsap.to(".lp-hero-content", {
        y: -120,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: ".lp-hero", start: "30% top", end: "bottom top", scrub: true },
      });
      gsap.to(".lp-ticker-track", {
        xPercent: -50,
        ease: "none",
        duration: 40,
        repeat: -1,
      });

      // ---- 2 the language barrier ----------------------------------------------
      const barrier = gsap.timeline({
        scrollTrigger: { trigger: ".lp-barrier", start: "top top", end: "bottom bottom", scrub: 0.8 },
      });
      barrier
        .from(".lp-barrier-before img", { scale: 1.12, ease: "none", duration: 1 }, 0)
        .from(".lp-frag", { opacity: 0, y: 40, stagger: 0.05, duration: 0.35 }, 0.05)
        .to(".lp-frag", { x: (i) => (i % 2 ? 60 : -60), y: (i) => -30 - (i % 3) * 25, ease: "none", duration: 0.6 }, 0.35)
        .to(".lp-barrier-copy-a", { opacity: 0, y: -30, duration: 0.2 }, 0.5)
        .to(".lp-frag", { opacity: 0, filter: "blur(10px)", duration: 0.25, stagger: 0.02 }, 0.55)
        .fromTo(
          ".lp-barrier-after",
          { clipPath: "inset(0% 0% 0% 100%)" },
          { clipPath: "inset(0% 0% 0% 0%)", ease: "power2.inOut", duration: 0.45 },
          0.55,
        )
        .from(".lp-barrier-after img", { scale: 1.15, ease: "none", duration: 0.6 }, 0.55)
        .fromTo(".lp-barrier-copy-b", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.2 }, 0.85)
        .to({}, { duration: 0.15 });

      // ---- 3 the translation moment -----------------------------------------
      const tr = gsap.timeline({
        scrollTrigger: { trigger: ".lp-translate", start: "top top", end: "bottom bottom", scrub: 0.6 },
      });
      tr.fromTo(".lp-translate-wave", { xPercent: -12, scale: 1.15 }, { xPercent: 12, scale: 1, ease: "none", duration: 1 }, 0)
        .from(".lp-translate-face-l", { xPercent: -18, opacity: 0, duration: 0.25 }, 0)
        .from(".lp-translate-face-r", { xPercent: 18, opacity: 0, duration: 0.25 }, 0.04)
        .from(".lp-translate-plane", { scaleY: 0, opacity: 0, duration: 0.15 }, 0.05)
        .from(".lp-tw-en > span", { opacity: 0.12, filter: "blur(6px)", y: 18, stagger: 0.06, duration: 0.12 }, 0.08)
        // The Tamil starts while the English is still being spoken.
        .from(".lp-tw-ta > span", { opacity: 0.12, filter: "blur(6px)", y: 18, stagger: 0.09, duration: 0.12 }, 0.3)
        .from(".lp-translate-note", { opacity: 0, y: 20, duration: 0.15 }, 0.78)
        .to({}, { duration: 0.1 });

      // ---- 6 scripts marquee ------------------------------------------------------
      gsap.utils.toArray<HTMLElement>(".lp-marquee-row").forEach((row, i) => {
        gsap.fromTo(
          row,
          { xPercent: i % 2 ? -18 : 0 },
          {
            xPercent: i % 2 ? 0 : -18,
            ease: "none",
            scrollTrigger: { trigger: ".lp-scripts", start: "top bottom", end: "bottom top", scrub: true },
          },
        );
      });

      // ---- 7 impact -------------------------------------------------------------
      gsap.utils.toArray<HTMLElement>(".lp-impact-card").forEach((card) => {
        gsap.fromTo(
          card.querySelector(".lp-impact-media"),
          { clipPath: "inset(18% 0% 0% 0% round 28px)" },
          {
            clipPath: "inset(0% 0% 0% 0% round 28px)",
            ease: "power3.out",
            duration: 1.4,
            scrollTrigger: { trigger: card, start: "top 90%", once: true },
          },
        );
        gsap.fromTo(
          card.querySelector("img"),
          { yPercent: -8, scale: 1.12 },
          { yPercent: 8, scale: 1.12, ease: "none", scrollTrigger: { trigger: card, start: "top bottom", end: "bottom top", scrub: true } },
        );
      });

      // ---- 9 closing --------------------------------------------------------------
      gsap
        .timeline({ scrollTrigger: { trigger: ".lp-closing", start: "top top", end: "bottom bottom", scrub: 0.6 } })
        .fromTo(
          ".lp-closing-frame",
          { clipPath: "inset(14% 12% 14% 12% round 36px)" },
          { clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "none", duration: 0.6 },
          0,
        )
        .fromTo(".lp-closing-frame img", { scale: 1.25 }, { scale: 1, ease: "none", duration: 0.6 }, 0)
        .from(".lp-closing .lp-line > span", { yPercent: 115, stagger: 0.08, duration: 0.25 }, 0.45)
        .from(".lp-closing-ctas", { opacity: 0, y: 24, duration: 0.2 }, 0.7)
        .to({}, { duration: 0.1 });
    }, root);

    // Pinned product sections only on wide screens; phones get native layouts.
    mm.add("(min-width: 900px)", () => {
      // ---- 4 how it works: stage advances one step per screen of scroll --------
      const how = document.querySelector<HTMLElement>(".lp-how");
      const steps = how ? how.querySelectorAll(".lp-step").length : 0;
      const st = ScrollTrigger.create({
        trigger: ".lp-how",
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const i = Math.min(steps - 1, Math.floor(self.progress * steps));
          how?.setAttribute("data-step", String(i));
          how?.style.setProperty("--how-progress", String(self.progress));
        },
      });

      // ---- 5 showcase: vertical scroll drives a horizontal gallery -------------
      const row = document.querySelector<HTMLElement>(".lp-showcase-row");
      const track = document.querySelector<HTMLElement>(".lp-showcase");
      const distance = () => (row ? row.scrollWidth - window.innerWidth : 0);
      const size = () => track && (track.style.height = `${distance() + window.innerHeight}px`);
      size();
      const tween = gsap.to(row, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: { trigger: track, start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true, onRefreshInit: size },
      });
      return () => {
        st.kill();
        tween.scrollTrigger?.kill();
        tween.kill();
        if (track) track.style.height = "";
      };
    });

    // Images that load late change section heights.
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh);

    return () => {
      window.removeEventListener("load", refresh);
      document.removeEventListener("click", onClick);
      mm.revert();
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      root.classList.remove("lp-motion");
    };
  }, []);

  return null;
}
