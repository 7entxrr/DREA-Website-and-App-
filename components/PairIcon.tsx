"use client";

/** Fixed identity colour per pair (never by rank). Unknown pairs take the next free slot. */
const KNOWN: Record<string, number> = { XAUUSD: 1, USTEC: 2, NAS100: 2 };
const SLOTS = ["var(--color-pair-1)", "var(--color-pair-2)", "var(--color-pair-3)", "var(--color-pair-4)"];

export function pairColor(symbol: string): string {
  const k = KNOWN[symbol.toUpperCase()];
  if (k) return SLOTS[k - 1];
  let h = 0;
  for (const c of symbol) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SLOTS[h % SLOTS.length];
}

const NAMES: Record<string, string> = {
  XAUUSD: "Gold / US Dollar",
  USTEC: "Nasdaq 100",
  NAS100: "Nasdaq 100",
};
export const pairName = (s: string) => NAMES[s.toUpperCase()] ?? s;

const FLAGS: Record<string, string> = {
  EUR: "🇪🇺",
  JPY: "🇯🇵",
  USD: "🇺🇸",
  CAD: "🇨🇦",
  GBP: "🇬🇧",
  AUD: "🇦🇺",
  NZD: "🇳🇿",
  CHF: "🇨🇭",
};

/** Coin-style badge: gold for metals, index badge, overlapping flags for FX. */
export function PairIcon({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const s = symbol.toUpperCase();
  const base = s.slice(0, 3);
  const quote = s.slice(3, 6);

  if (s.startsWith("XAU")) {
    // gold: three bars on an amber coin
    return (
      <svg width={size} height={size} viewBox="0 0 447 447" className="shrink-0" aria-label="Gold">
        <circle cx="223.5" cy="223.5" r="223.5" fill="#FFB000" />
        <path fill="#fff" d="M186 118h77l37 76H147zM95 223h76l38 76H56zM277 223h76l37 76H238z" />
      </svg>
    );
  }
  if (s === "USTEC" || s === "NAS100" || s === "US100" || s === "NDX") {
    // Nasdaq mark
    return (
      <svg width={size} height={size} viewBox="0 0 600 600" className="shrink-0 overflow-hidden rounded-xl" aria-label="Nasdaq">
        <rect width="600" height="600" fill="#0090BA" />
        <path
          fill="#fff"
          d="M216 213h80c3 0 4 2 3 4L211 461H128l78-238c2-6 6-10 10-10zM395 138h87l-79 238c-2 6-7 9-13 9h-87zM300 226c4-5 10-5 14 0l18 56-21 82c-3 9-15 11-20 3l-23-51z"
        />
      </svg>
    );
  }
  if (FLAGS[base] && FLAGS[quote]) {
    const f = size * 0.68;
    return (
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <span
          className="absolute left-0 top-0 grid place-items-center overflow-hidden rounded-full bg-panel-3 ring-2 ring-panel"
          style={{ width: f, height: f, fontSize: f * 0.82, lineHeight: 1 }}
        >
          {FLAGS[base]}
        </span>
        <span
          className="absolute bottom-0 right-0 grid place-items-center overflow-hidden rounded-full bg-panel-3 ring-2 ring-panel"
          style={{ width: f, height: f, fontSize: f * 0.82, lineHeight: 1 }}
        >
          {FLAGS[quote]}
        </span>
      </div>
    );
  }
  // index / anything else
  const label = s === "USTEC" || s === "NAS100" ? "100" : s.slice(0, 3);
  return (
    <div
      className="grid shrink-0 place-items-center rounded-xl font-extrabold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.32,
        background: "linear-gradient(135deg,#b49bff 0%,#7c4dff 55%,#4b22c9 100%)",
        boxShadow: "inset 0 1px 0 rgb(255 255 255 / .35)",
      }}
    >
      {label}
    </div>
  );
}
