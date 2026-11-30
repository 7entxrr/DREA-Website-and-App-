"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HistoryData } from "@/lib/types";
import { fmt, money } from "@/lib/client";
import { Panel } from "./ui";

type Day = HistoryData["days"][number];

// ============================================================================================
// stats from the 400-day summary

export interface FunStats {
  traded: Day[]; // days with closed trades, oldest first
  greenDays: number;
  bestStreak: number;
  curStreak: number;
  bestDay: number;
  realized: number;
  trades: number;
  wins: number;
  pairNet: Record<string, number>;
  perfectWeek: number; // most green days inside one Mon–Sun week
  topBalance: number;
}

const k2ms = (k: number) => {
  const s = String(k);
  return Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
};

export function funStats(all: HistoryData, todayK: number, equity: number): FunStats {
  const traded = all.days.filter((d) => d.trades > 0).sort((a, b) => a.day - b.day);
  let best = 0;
  let run = 0;
  for (const d of traded) {
    run = d.net > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let cur = 0;
  for (let i = traded.length - 1; i >= 0; i--) {
    const d = traded[i];
    if (d.day === todayK && d.net <= 0) continue; // a red "so far" today doesn't break it yet
    if (d.net > 0) cur++;
    else break;
  }
  const weeks = new Map<number, number>();
  for (const d of traded) {
    if (d.net <= 0) continue;
    const ms = k2ms(d.day);
    const monday = ms - ((new Date(ms).getUTCDay() + 6) % 7) * 86400000;
    weeks.set(monday, (weeks.get(monday) ?? 0) + 1);
  }
  const pairNet: Record<string, number> = {};
  for (const s of all.bySymbol) pairNet[s.symbol.toUpperCase()] = s.net;
  return {
    traded,
    greenDays: traded.filter((d) => d.net > 0).length,
    bestStreak: best,
    curStreak: cur,
    bestDay: Math.max(0, ...traded.map((d) => d.net)),
    realized: all.realized,
    trades: all.trades,
    wins: all.wins,
    pairNet,
    perfectWeek: Math.max(0, ...weeks.values()),
    topBalance: Math.max(equity, all.endBalance ?? 0, ...all.days.map((d) => d.balance ?? 0)),
  };
}

// ============================================================================================
// level / XP

const LEVELS = ["Rookie", "Apprentice", "Trader", "Skilled Trader", "Pro", "Expert", "Elite", "Master", "Grandmaster", "Market Wizard"];
/** total XP needed to reach level L (L starts at 1) */
const xpFor = (L: number) => 1500 * (L - 1) * (L - 1);

export function xpOf(st: FunStats) {
  const fromTrades = st.wins; // +1 per trade closed in profit
  const fromDays = st.greenDays * 100; // +100 per green day
  const fromProfit = Math.floor(Math.max(0, st.realized) / 5); // +1 per $5 realized
  const xp = fromTrades + fromDays + fromProfit;
  let L = 1;
  while (xp >= xpFor(L + 1)) L++;
  const name = L <= LEVELS.length ? LEVELS[L - 1] : `${LEVELS[LEVELS.length - 1]} ${L - LEVELS.length + 1}`;
  return { xp, L, name, lo: xpFor(L), hi: xpFor(L + 1), fromTrades, fromDays, fromProfit };
}

// ============================================================================================
// badges

export interface Badge {
  id: string;
  icon: string;
  name: string;
  desc: string;
  /** 0..1 */
  progress: number;
}

export function badgesOf(st: FunStats): Badge[] {
  const p = (v: number, goal: number) => Math.max(0, Math.min(1, v / goal));
  const gold = st.pairNet.XAUUSD ?? 0;
  const ndx = (st.pairNet.USTEC ?? 0) + (st.pairNet.NAS100 ?? 0);
  return [
    { id: "green1", icon: "🌱", name: "First green day", desc: "Finish a day in profit", progress: p(st.greenDays, 1) },
    { id: "streak3", icon: "🔥", name: "On fire", desc: "3 green days in a row", progress: p(st.bestStreak, 3) },
    { id: "streak7", icon: "⚡", name: "Unstoppable", desc: "7 green days in a row", progress: p(st.bestStreak, 7) },
    { id: "streak30", icon: "👑", name: "Legend", desc: "30 green days in a row", progress: p(st.bestStreak, 30) },
    { id: "week5", icon: "🗓️", name: "Perfect week", desc: "5 green days in one week", progress: p(st.perfectWeek, 5) },
    { id: "day500", icon: "💵", name: "$500 day", desc: "Make $500 in one day", progress: p(st.bestDay, 500) },
    { id: "day1k", icon: "💰", name: "$1k day", desc: "Make $1,000 in one day", progress: p(st.bestDay, 1000) },
    { id: "day2k", icon: "🚀", name: "$2k day", desc: "Make $2,000 in one day", progress: p(st.bestDay, 2000) },
    { id: "t1k", icon: "🎯", name: "1,000 trades", desc: "Close 1,000 trades", progress: p(st.trades, 1000) },
    { id: "t10k", icon: "🏭", name: "Trade machine", desc: "Close 10,000 trades", progress: p(st.trades, 10000) },
    { id: "gold", icon: "🥇", name: "Gold master", desc: "Make $2,000 on XAUUSD", progress: p(gold, 2000) },
    { id: "ndx", icon: "📈", name: "Nasdaq master", desc: "Make $2,000 on USTEC", progress: p(ndx, 2000) },
    { id: "p10k", icon: "🏆", name: "$10k profit", desc: "Realize $10,000 in total", progress: p(st.realized, 10000) },
    { id: "club10", icon: "🏦", name: "$10k club", desc: "Reach $10,000 equity", progress: p(st.topBalance, 10000) },
    { id: "club25", icon: "💎", name: "$25k club", desc: "Reach $25,000 equity", progress: p(st.topBalance, 25000) },
  ];
}

/** Fires an event when a badge is earned for the first time (remembered per browser). First load only records. */
export function useBadgeUnlocks(login: number | undefined, badges: Badge[] | null) {
  const [event, setEvent] = useState<{ id: number; title: string; sub: string } | null>(null);
  const earned = badges?.filter((b) => b.progress >= 1).map((b) => b.id).join(",") ?? null;
  useEffect(() => {
    if (!login || earned === null || !badges) return;
    const key = `drea-badges-${login}`;
    let seen: string[] | null = null;
    try {
      seen = JSON.parse(localStorage.getItem(key) || "null");
    } catch {
      /* storage blocked */
    }
    const now = earned ? earned.split(",") : [];
    if (seen) {
      const fresh = now.filter((id) => !seen!.includes(id));
      if (fresh.length) {
        const b = badges.find((x) => x.id === fresh[0])!;
        setEvent({ id: Date.now(), title: `Badge unlocked: ${b.icon} ${b.name}`, sub: b.desc });
      }
    }
    try {
      localStorage.setItem(key, JSON.stringify([...new Set([...(seen ?? []), ...now])]));
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [login, earned]);
  return event;
}

export function LevelCard({ st }: { st: FunStats }) {
  const x = xpOf(st);
  const badges = badgesOf(st);
  const got = badges.filter((b) => b.progress >= 1).length;
  const pct = ((x.xp - x.lo) / (x.hi - x.lo)) * 100;
  const [open, setOpen] = useState<string | null>(null);
  const sel = badges.find((b) => b.id === open);
  const R = 34;
  const C = 2 * Math.PI * R;

  return (
    <Panel className="card-glow p-5">
      <div className="flex items-center gap-4">
        <div className="relative h-20 w-20 shrink-0">
          <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
            <circle cx="40" cy="40" r={R} fill="none" stroke="var(--color-panel-3)" strokeWidth="7" />
            <circle
              cx="40"
              cy="40"
              r={R}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct / 100)}
              style={{ transition: "stroke-dashoffset .8s ease" }}
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center leading-none">
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-muted">Level</div>
              <div className="num text-2xl font-extrabold">{x.L}</div>
            </div>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">Your rank</div>
          <div className="truncate text-xl font-extrabold text-accent">{x.name}</div>
          <div className="num mt-1 text-sm">
            <b>{x.xp.toLocaleString("en-US")}</b> <span className="text-muted">XP</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel-3">
            <div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${pct}%` }} />
          </div>
          <div className="num mt-1 text-[11px] text-muted">
            {(x.hi - x.xp).toLocaleString("en-US")} XP to Level {x.L + 1}
          </div>
        </div>
      </div>

      <div className="num mt-4 grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-lg bg-panel-2 px-2.5 py-2">
          <div className="text-muted">Profit trades</div>
          <div className="font-bold">+{x.fromTrades.toLocaleString("en-US")} XP</div>
        </div>
        <div className="rounded-lg bg-panel-2 px-2.5 py-2">
          <div className="text-muted">Green days</div>
          <div className="font-bold">+{x.fromDays.toLocaleString("en-US")} XP</div>
        </div>
        <div className="rounded-lg bg-panel-2 px-2.5 py-2">
          <div className="text-muted">$5 profit = 1</div>
          <div className="font-bold">+{x.fromProfit.toLocaleString("en-US")} XP</div>
        </div>
      </div>

      <div className="mb-2 mt-5 flex items-baseline justify-between">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted">Badges</div>
        <div className="num text-xs text-muted">
          <b className="text-ink">{got}</b> / {badges.length} unlocked
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 xl:grid-cols-8">
        {badges.map((b) => {
          const done = b.progress >= 1;
          return (
            <button
              key={b.id}
              type="button"
              title={`${b.name}: ${b.desc}`}
              onClick={() => setOpen(open === b.id ? null : b.id)}
              className={`relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border px-1 pb-3 pt-2.5 transition ${
                done ? "border-accent/40 bg-accent/10 shadow-[0_0_14px] shadow-accent/10" : "border-line bg-panel-2"
              } ${open === b.id ? "ring-2 ring-ink" : ""}`}
            >
              <span className={`text-2xl leading-none ${done ? "" : "opacity-30 grayscale"}`}>{b.icon}</span>
              <span className={`w-full truncate text-center text-[10px] font-semibold ${done ? "text-ink" : "text-dim"}`}>{b.name}</span>
              {!done && (
                <span className="absolute inset-x-2 bottom-1 h-1 overflow-hidden rounded-full bg-panel-3">
                  <span className="block h-full bg-muted" style={{ width: `${b.progress * 100}%` }} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-3 min-h-10 rounded-xl bg-panel-2 px-3 py-2 text-sm">
        {sel ? (
          <>
            <b>
              {sel.icon} {sel.name}
            </b>{" "}
            <span className="text-muted">· {sel.desc}</span>
            <span className={`num ml-1 text-xs font-bold ${sel.progress >= 1 ? "text-accent" : "text-muted"}`}>
              {sel.progress >= 1 ? "✓ Unlocked" : `${fmt(sel.progress * 100, 0)}%`}
            </span>
          </>
        ) : (
          <span className="text-muted">Tap a badge to see how to unlock it</span>
        )}
      </div>
    </Panel>
  );
}

// ============================================================================================
// profit in real things (₹)

/** Real products and prices, checked by hand on PRICES_CHECKED (store sites block automatic price fetching).
 *  price = what one costs; src = where the price is from; url = where to buy / book. */
const PRICES_CHECKED = "20 Nov 2026";
interface Thing {
  icon: string;
  one: string;
  many: string;
  product: string;
  inr: number;
  src: string;
  url?: string;
  note?: string;
}
const THINGS: Thing[] = [
  { icon: "☕", one: "cutting chai", many: "cutting chais", product: "Cutting chai at the tapri", inr: 15, src: "Typical street price", note: "Varies by city" },
  { icon: "🍔", one: "McAloo Tikki", many: "McAloo Tikkis", product: "McDonald's McAloo Tikki burger", inr: 79, src: "McDonald's India menu", url: "https://www.mcdelivery.co.in/", note: "Price varies by city/outlet" },
  { icon: "⛽", one: "litre of petrol", many: "litres of petrol", product: "Petrol, 1 litre (Delhi)", inr: 102.12, src: "Delhi pump price", url: "https://www.goodreturns.in/petrol-price-in-new-delhi.html" },
  { icon: "🎬", one: "movie ticket", many: "movie tickets", product: "PVR INOX movie ticket", inr: 315, src: "PVR INOX average ticket price (Q4 FY26)", url: "https://www.pvrcinemas.com/" },
  { icon: "🍕", one: "large Farmhouse pizza", many: "large Farmhouse pizzas", product: "Domino's Farmhouse pizza, large", inr: 705, src: "Domino's India menu", url: "https://www.dominos.co.in/menu", note: "Price varies by city/crust" },
  { icon: "👟", one: "pair of Air Force 1", many: "pairs of Air Force 1", product: "Nike Air Force 1 '07 (men)", inr: 7495, src: "Nike India", url: "https://www.nike.in/nike-air-force-1-07-men-s-shoes/p/24948346" },
  { icon: "✈️", one: "flight to Goa", many: "flights to Goa", product: "Delhi → Goa one-way flight", inr: 8500, src: "Typical nonstop fare booked a week ahead", url: "https://www.makemytrip.com/flights/new_delhi-goa-cheap-airtickets.html", note: "Fares change daily" },
  { icon: "🎧", one: "AirPods 5", many: "AirPods 5", product: "Apple AirPods 5", inr: 14900, src: "Apple India", url: "https://www.apple.com/in/shop/buy-airpods/airpods-5" },
  { icon: "📱", one: "iPhone 18 Pro", many: "iPhone 18 Pros", product: "Apple iPhone 18 Pro (256 GB)", inr: 164900, src: "Apple India", url: "https://www.apple.com/in/shop/buy-iphone/iphone-18-pro" },
  { icon: "🏍️", one: "Royal Enfield Classic 350", many: "Royal Enfield Classic 350s", product: "Royal Enfield Classic 350 (Redditch)", inr: 188934, src: "Ex-showroom Delhi", url: "https://www.royalenfield.com/in/en/motorcycles/classic-350/", note: "On-road ≈ ₹2.27 lakh" },
  { icon: "🚗", one: "Maruti Swift", many: "Maruti Swifts", product: "Maruti Suzuki Swift LXi", inr: 583900, src: "Ex-showroom", url: "https://www.marutisuzuki.com/swift", note: "On-road Delhi ≈ ₹6.67 lakh" },
];
const rs = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

type Span = "today" | "month" | "all";
const SPAN_LABEL: Record<Span, string> = { today: "Today", month: "This month", all: "All time" };

/** "7.2", "18", "1,204" */
function thingCount(inr: number, price: number) {
  const n = inr / price;
  return n >= 10 ? Math.floor(n).toLocaleString("en-IN") : fmt(Math.floor(n * 10) / 10, n % 1 < 0.05 ? 0 : 1);
}

/** Full-screen list of every item: how many you can buy, and progress towards the ones you can't yet. */
function ThingsExpanded({ amounts, usdInr, unit = "$1", start, onClose }: { amounts: Record<Span, number>; usdInr: number; unit?: string; start: Span; onClose: () => void }) {
  const [span, setSpan] = useState<Span>(start);
  const inr = Math.max(0, Math.round(amounts[span] * usdInr));
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  const list = [...THINGS].sort((a, b) => a.inr - b.inr);
  const can = list.filter((t) => inr >= t.inr);
  const next = list.find((t) => inr < t.inr);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Your profit could buy"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl animate-[pop_.3s_ease-out] flex-col overflow-hidden rounded-t-3xl border border-line bg-panel sm:rounded-3xl"
      >
        <div className="border-b border-line p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">Your profit could buy</div>
              <div className={`num mt-1 text-4xl font-extrabold ${inr > 0 ? "text-accent" : "text-muted"}`}>₹{inr.toLocaleString("en-IN")}</div>
              <div className="num mt-1 text-xs text-muted">
                {money(amounts[span], unit.startsWith("1 ") ? unit.slice(2) : "USD")} · {SPAN_LABEL[span].toLowerCase()} · {unit} = ₹{usdInr}
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-panel-2 text-muted hover:text-ink">
              ✕
            </button>
          </div>
          <div className="mt-4 flex rounded-xl bg-panel-2 p-1 text-xs font-semibold">
            {(Object.keys(SPAN_LABEL) as Span[]).map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setSpan(x)}
                className={`flex-1 rounded-lg py-2 transition ${span === x ? "bg-panel-3 text-ink" : "text-muted hover:text-ink"}`}
              >
                {SPAN_LABEL[x]}
              </button>
            ))}
          </div>
          <div className="mt-3 text-sm text-muted">
            {can.length ? (
              <>
                You can afford <b className="text-ink">{can.length}</b> of {list.length} items
                {next && (
                  <>
                    {" "}
                    · next up {next.icon} <b className="text-ink">{next.one}</b> in{" "}
                    <b className="num text-ink">{rs(Math.ceil(next.inr - inr))}</b>
                  </>
                )}
              </>
            ) : (
              <>☕ No profit yet. The first TP buys the chai!</>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {list.map((t) => {
            const ok = inr >= t.inr;
            const pct = Math.min(100, (inr / t.inr) * 100);
            return (
              <div key={t.one} className={`rounded-2xl border p-3.5 ${ok ? "border-accent/30 bg-accent/5" : "border-line bg-panel-2"}`}>
                <div className="flex items-center gap-3">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-panel-3 text-2xl ${ok ? "" : "opacity-50 grayscale"}`}>{t.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-sm font-semibold leading-tight">{t.product}</div>
                    <div className="num text-[11px] text-muted">
                      <b className="text-ink">{rs(t.inr)}</b> each · {t.src}
                    </div>
                  </div>
                  <div className="text-right">
                    {ok ? (
                      <>
                        <div className="num text-xl font-extrabold text-accent">×{thingCount(inr, t.inr)}</div>
                      </>
                    ) : (
                      <div className="num text-sm font-bold text-muted">{fmt(pct, 0)}%</div>
                    )}
                  </div>
                </div>
                {!ok && (
                  <div className="mt-2.5">
                    <div className="h-1.5 overflow-hidden rounded-full bg-panel-3">
                      <div className="h-full rounded-full bg-accent/70" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="num mt-1 text-[11px] text-muted">{rs(Math.ceil(t.inr - inr))} to go</div>
                  </div>
                )}
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line/60 pt-2 text-[11px]">
                  <span className="truncate text-dim">{t.note ?? ""}</span>
                  {t.url ? (
                    <a
                      href={t.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`shrink-0 rounded-lg px-2.5 py-1 font-bold transition ${ok ? "bg-accent text-accent-ink hover:brightness-110" : "bg-panel-3 text-ink hover:bg-line"}`}
                    >
                      {ok ? "Buy now" : "View"} ↗
                    </a>
                  ) : (
                    <span className="shrink-0 text-dim">At any tapri ☕</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-center text-[11px] text-dim">
          Real prices checked on {PRICES_CHECKED} from the official / listed sites. Prices change; the store page has the final price.
        </p>
        </div>
      </div>
    </div>
  );
}

export function ProfitThings({ today, month, all, usdInr, unit = "$1" }: { today: number; month: number; all: number; usdInr: number; unit?: string }) {
  const [span, setSpan] = useState<"today" | "month">("today");
  const [expanded, setExpanded] = useState(false);
  const close = useCallback(() => setExpanded(false), []); // stable: the dashboard re-renders 4×/s
  const [shift, setShift] = useState(0);
  const inr = Math.round((span === "today" ? today : month) * usdInr);
  const fits = useMemo(() => THINGS.filter((t) => inr / t.inr >= 1 && inr / t.inr < 5000).sort((a, b) => b.inr - a.inr), [inr]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    timer.current = setInterval(() => setShift((n) => n + 1), 7000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);
  const pick = fits.length ? [0, 1, 2].map((i) => fits[(shift + i) % fits.length]).filter((t, i, a) => a.indexOf(t) === i) : [];
  const count = (t: (typeof THINGS)[number]) => thingCount(inr, t.inr);

  return (
    <Panel className="p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">Your profit could buy</div>
          <div className={`num mt-1 text-xl font-extrabold ${inr > 0 ? "text-accent" : "text-muted"}`}>₹{Math.max(0, inr).toLocaleString("en-IN")}</div>
        </div>
        <div className="flex rounded-lg bg-panel-2 p-0.5 text-[11px] font-semibold">
          {(["today", "month"] as const).map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => setSpan(x)}
              className={`rounded-md px-2.5 py-1 ${span === x ? "bg-panel-3 text-ink" : "text-muted"}`}
            >
              {x === "today" ? "Today" : "This month"}
            </button>
          ))}
        </div>
      </div>
      {pick.length ? (
        <div className="mt-4 flex flex-col gap-2">
          {pick.map((t) => (
            <div key={t.one} className="flex animate-[pop_.4s_ease-out] items-center gap-3 rounded-xl bg-panel-2 px-3 py-2">
              <span className="text-2xl">{t.icon}</span>
              <span className="num text-lg font-extrabold">{count(t)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink/90">{inr / t.inr < 2 ? t.one : t.many}</span>
                <span className="num block truncate text-[11px] text-muted">
                  {rs(t.inr)} each · {t.src}
                </span>
              </span>
              {t.url && (
                <a href={t.url} target="_blank" rel="noopener noreferrer" title={`Open ${t.src}`} className="shrink-0 rounded-md bg-panel-3 px-2 py-1 text-[11px] font-bold text-ink hover:bg-line">
                  ↗
                </a>
              )}
            </div>
          ))}
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setShift((n) => n + 1)} className="text-[11px] font-semibold text-muted hover:text-ink">
              🎲 Shuffle
            </button>
            <button type="button" onClick={() => setExpanded(true)} className="rounded-lg bg-panel-2 px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-panel-3">
              View all ⤢
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-xl bg-panel-2 px-3 py-4 text-sm text-muted">
          ☕ No profit yet {span === "today" ? "today" : "this month"}. The first TP buys the chai!
          <button type="button" onClick={() => setExpanded(true)} className="mt-2 block text-[11px] font-semibold text-ink">
            View all ⤢
          </button>
        </div>
      )}
      {expanded && <ThingsExpanded amounts={{ today, month, all }} usdInr={usdInr} unit={unit} start={span} onClose={close} />}
    </Panel>
  );
}

// ============================================================================================
// thought of the day

const QUOTES = [
  "Small green days add up to big green months.",
  "The plan works when you let it work.",
  "Protect the account first; profits follow.",
  "Patience is a position too.",
  "Consistency beats intensity, every single time.",
  "Let the system trade. You manage the risk.",
  "One good basket at a time.",
  "The market rewards discipline, not excitement.",
  "Don't chase yesterday's move. Trade today's.",
  "A calm mind sees more setups.",
  "Every red day is tuition. Learn, then move on.",
  "Compounding is quiet until it isn't.",
  "Stick to the rules on the boring days too.",
  "Your edge shows up over hundreds of trades, not one.",
  "Respect the stop. It is there to keep you in the game.",
  "Process over P/L.",
  "The best trade is the one that follows your plan.",
  "Growth is a staircase, not an elevator.",
  "Stay humble when green, stay steady when red.",
  "Don't fix what is working. Improve what is not.",
  "Capital you keep is capital that keeps working.",
  "Good traders wait. Great traders wait calmly.",
  "Progress, not perfection.",
  "Today's discipline is next month's equity curve.",
  "Fear and greed are loud. Your rules are louder.",
  "Trust the data, not the mood.",
  "Little by little, the account becomes a lot.",
  "Rest is part of the strategy too.",
  "Win the week, not just the trade.",
  "Keep showing up. The streak takes care of itself.",
];

export function DailyQuote({ dayK }: { dayK: number }) {
  // same quote all day, a new one each trading day
  const q = QUOTES[Math.floor(k2ms(dayK) / 86400000) % QUOTES.length];
  return (
    <Panel className="relative overflow-hidden p-5">
      <div className="pointer-events-none absolute right-3 top-1 font-serif text-7xl leading-none text-accent/15">“</div>
      <div className="text-xs font-semibold uppercase tracking-wider text-muted">Thought of the day</div>
      <p className="mt-2 text-lg font-bold leading-snug">{q}</p>
    </Panel>
  );
}
