"use client";
import { useEffect, useRef, useState } from "react";
import { fmt } from "@/lib/client";
import { playBasketWin } from "@/lib/sound";

/**
 * Equity milestones (kept per browser in localStorage):
 *  - every new round $1,000 level the equity reaches for the first time
 *  - a new all-time high equity, celebrated at most once per server day
 * The first load only records the current level, so opening the page never celebrates.
 */
const STEP = 1000;

interface Saved {
  ath: number;
  level: number;
  athDay: number;
}

export function useMilestones(login: number | undefined, equity: number | undefined, dayK: number) {
  const [event, setEvent] = useState<{ id: number; title: string; sub: string } | null>(null);
  const last = useRef(0);

  useEffect(() => {
    if (!login || !equity || equity <= 0) return;
    const key = `drea-milestones-${login}`;
    let s: Saved | null = null;
    try {
      s = JSON.parse(localStorage.getItem(key) || "null");
    } catch {
      /* storage blocked */
    }
    const level = Math.floor(equity / STEP);
    if (!s) {
      s = { ath: equity, level, athDay: dayK };
    } else {
      let hit: { title: string; sub: string } | null = null;
      if (level > s.level) {
        hit = { title: `Equity crossed $${fmt(level * STEP, 0)}!`, sub: "New milestone unlocked 🏁" };
        s.level = level;
      }
      if (equity > s.ath) {
        if (!hit && s.athDay !== dayK) hit = { title: "New all-time high!", sub: `Equity $${fmt(equity, 2)} 🚀` };
        if (hit) s.athDay = dayK;
        s.ath = equity;
      }
      // don't stack celebrations: one per 30 s at most
      if (hit && Date.now() - last.current > 30000) {
        last.current = Date.now();
        setEvent({ id: Date.now(), ...hit });
      }
    }
    try {
      localStorage.setItem(key, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }, [login, equity, dayK]);

  return event;
}

const COLORS = ["#c8f031", "#4ade80", "#8b5cf6", "#f59e0b", "#f43f5e", "#38bdf8", "#ffffff"];

/** Full-screen confetti burst plus a banner. Pointer events pass through. */
export function Confetti({ event }: { event: { id: number; title: string; sub: string } | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [show, setShow] = useState<typeof event>(null);

  useEffect(() => {
    if (!event) return;
    setShow(event);
    playBasketWin();
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const W = innerWidth;
    const H = innerHeight;
    const parts = Array.from({ length: 220 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const ang = (fromLeft ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9;
      const sp = 9 + Math.random() * 11;
      return {
        x: fromLeft ? 0 : W,
        y: H * 0.75,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        col: COLORS[i % COLORS.length],
      };
    });
    let raf = 0;
    const t0 = performance.now();
    const frame = (t: number) => {
      const el = t - t0;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = el > 3500 ? Math.max(0, 1 - (el - 3500) / 1000) : 1;
      for (const p of parts) {
        p.vy += 0.28;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)));
        ctx.restore();
      }
      if (el < 4500) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(frame);
    const hide = setTimeout(() => setShow(null), 5000);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hide);
    };
  }, [event]);

  return (
    <>
      <canvas ref={canvas} className="pointer-events-none fixed inset-0 z-[60] h-screen w-screen" />
      {show && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-[61] flex justify-center px-4">
          <div className="animate-[pop_.5s_ease-out] rounded-2xl border border-accent/40 bg-panel/95 px-6 py-4 text-center shadow-[0_20px_60px] shadow-accent/20 backdrop-blur">
            <div className="text-3xl">🎉</div>
            <div className="mt-1 text-lg font-extrabold text-accent">{show.title}</div>
            <div className="num text-sm text-muted">{show.sub}</div>
          </div>
        </div>
      )}
    </>
  );
}
