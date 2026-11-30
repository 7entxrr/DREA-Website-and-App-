"use client";

/**
 * Small synthesized sounds (no audio files). Browsers only allow sound after the
 * user has clicked something on the page, so the page calls unlockSound() on the first interaction.
 */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  return ctx;
}

/** Returns true once audio is allowed to play. */
export async function unlockSound(): Promise<boolean> {
  const c = ac();
  if (!c) return false;
  if (c.state === "suspended") await c.resume().catch(() => {});
  return c.state === "running";
}

function tone(c: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, gain = 0.18) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(c.destination);
  o.start(start);
  o.stop(start + dur + 0.05);
}

/** Basket closed in profit: bright rising "cash" chime (C6 E6 G6 C7). */
export function playBasketWin() {
  const c = ac();
  if (!c || c.state !== "running") return;
  const t = c.currentTime + 0.02;
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(c, f, t + i * 0.09, 0.45, "triangle"));
  tone(c, 4186, t + 0.36, 0.25, "sine", 0.06); // sparkle
}

/** Basket closed below zero: soft falling two-note tone. */
export function playBasketLoss() {
  const c = ac();
  if (!c || c.state !== "running") return;
  const t = c.currentTime + 0.02;
  tone(c, 523.25, t, 0.35, "sine");
  tone(c, 392, t + 0.18, 0.5, "sine");
}

/** Trailing (PYR) lot opened: quick double "pop" going up (G5 -> D6). */
export function playLotOpen() {
  const c = ac();
  if (!c || c.state !== "running") return;
  const t = c.currentTime + 0.02;
  tone(c, 784, t, 0.12, "square", 0.12);
  tone(c, 1174.7, t + 0.1, 0.18, "square", 0.12);
}

/** One position closed by SL / trailing: short bell "ding" (A5), louder when in profit. */
export function playPositionClose(profit: boolean) {
  const c = ac();
  if (!c || c.state !== "running") return;
  const t = c.currentTime + 0.02;
  tone(c, profit ? 880 : 440, t, 0.35, "sine", 0.22);
  tone(c, profit ? 1760 : 660, t + 0.05, 0.25, "triangle", 0.08);
}
