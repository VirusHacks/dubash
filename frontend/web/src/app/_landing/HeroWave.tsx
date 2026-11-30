"use client";

import { useEffect, useRef } from "react";

/**
 * Two organic voice lines that braid across the hero: sage (your voice) on the
 * left becomes mint (their language) on the right. Plain 2D canvas, a few
 * hundred points a frame; it stops when off screen or the tab is hidden, and
 * draws a single still frame for reduced motion.
 */
export default function HeroWave({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    let t = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const line = (phase: number, amp: number, freq: number, alpha: number, width: number) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, `rgba(168, 188, 168, 0)`);
      grad.addColorStop(0.18, `rgba(168, 188, 168, ${alpha})`);
      grad.addColorStop(0.5, `rgba(200, 230, 163, ${alpha})`);
      grad.addColorStop(0.82, `rgba(200, 230, 163, ${alpha})`);
      grad.addColorStop(1, `rgba(200, 230, 163, 0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = width;
      ctx.beginPath();
      const mid = h / 2;
      for (let x = 0; x <= w; x += 4) {
        const u = x / w;
        // Speech-like envelope: syllable bursts that drift along the line.
        const env = 0.35 + 0.65 * Math.pow(Math.sin(u * Math.PI), 1.4) * (0.6 + 0.4 * Math.sin(u * 9 - t * 1.3 + phase));
        // Rhythm changes after the midpoint: the same sentence in another language.
        const f = u < 0.5 ? freq : freq * 1.45;
        const y = mid + Math.sin(u * f + t * 2 + phase) * amp * env + Math.sin(u * f * 2.3 - t * 1.4) * amp * 0.25 * env;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const amp = Math.min(h * 0.32, 70);
      line(0, amp, 18, 0.55, 1.5);
      line(1.7, amp * 0.8, 22, 0.35, 1.25);
      line(3.1, amp * 0.55, 27, 0.22, 1);
      line(4.6, amp * 0.35, 14, 0.16, 1);
    };

    const loop = () => {
      t += 0.012;
      draw();
      raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };

    resize();
    draw();
    if (reduce) return;

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(loop);
    });
    io.observe(canvas);
    const onVis = () => {
      if (!document.hidden && visible && !raf) raf = requestAnimationFrame(loop);
    };
    document.addEventListener("visibilitychange", onVis);
    const ro = new ResizeObserver(() => {
      resize();
      draw();
    });
    ro.observe(canvas);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden />;
}
