"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ClosedDeal, HistoryData } from "@/lib/types";
import { fetchHistory, fmt, money, pnlClass, toIst } from "@/lib/client";
import { keyLabel, serverDay, toKey } from "@/lib/useHistory";
import { PairIcon } from "./PairIcon";
import { Panel } from "./ui";

type Day = HistoryData["days"][number];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "YYYYMMDD" number -> UTC ms of that calendar day */
const k2ms = (k: number) => {
  const s = String(k);
  return Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
};
const ms2k = (ms: number) => +new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
/** Monday of the week that holds day k */
const weekStart = (k: number) => {
  const ms = k2ms(k);
  const wd = (new Date(ms).getUTCDay() + 6) % 7;
  return ms2k(ms - wd * 86400000);
};
const addDays = (k: number, n: number) => ms2k(k2ms(k) + n * 86400000);
const compact = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1000 ? `${fmt(a / 1000, 1)}k` : fmt(a, 0);
  return `${v < 0 ? "−" : "+"}${s}`;
};

// --------------------------------------------------------------------------------------------
// data

// closed days never change, so keep them for the whole browser session
const dayCache = new Map<number, ClosedDeal[]>();

/** Closed deals of the given days, one bridge call per day (the bridge returns max 2000 deals per call). */
function useDeals(dayKeys: number[], todayK: number) {
  const [deals, setDeals] = useState<ClosedDeal[] | null>(null);
  const [progress, setProgress] = useState(0);
  const sig = dayKeys.join(",");
  const tick = useRef(0);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!dayKeys.includes(todayK)) return;
    const t = setInterval(() => setRefresh((n) => n + 1), 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, todayK]);
  useEffect(() => {
    const n = ++tick.current;
    (async () => {
      let done = 0;
      for (const k of dayKeys) {
        if (k === todayK || !dayCache.has(k)) {
          const r = await fetchHistory(String(k), String(k));
          if (n !== tick.current) return;
          if (r.ok && r.data) dayCache.set(k, r.data.deals);
        }
        setProgress(++done / Math.max(1, dayKeys.length));
      }
      if (n !== tick.current) return;
      setDeals(dayKeys.flatMap((k) => dayCache.get(k) ?? []));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, todayK, refresh]);
  return { deals, progress };
}

interface Basket {
  symbol: string;
  side: "buy" | "sell";
  n: number;
  lots: number;
  net: number;
  start: number;
  end: number;
  exit: "TP" | "SL" | "Mixed" | "Manual";
}

/** A basket = exits of one pair, same direction, each less than 60 s after the previous one. */
function toBaskets(deals: ClosedDeal[]): Basket[] {
  const by = new Map<string, ClosedDeal[]>();
  for (const d of deals) (by.get(d.symbol) ?? by.set(d.symbol, []).get(d.symbol)!).push(d);
  const out: Basket[] = [];
  for (const [symbol, list] of by) {
    list.sort((a, b) => a.time - b.time || a.deal - b.deal);
    let cur: ClosedDeal[] = [];
    const flush = () => {
      if (!cur.length) return;
      const tp = cur.some((d) => /^\[tp/i.test(d.comment));
      const sl = cur.some((d) => /^\[sl/i.test(d.comment));
      out.push({
        symbol,
        side: cur[0].side,
        n: cur.length,
        lots: cur.reduce((t, d) => t + d.volume, 0),
        net: cur.reduce((t, d) => t + d.net, 0),
        start: cur[0].time,
        end: cur[cur.length - 1].time,
        exit: tp && sl ? "Mixed" : tp ? "TP" : sl ? "SL" : "Manual",
      });
      cur = [];
    };
    for (const d of list) {
      const last = cur[cur.length - 1];
      if (last && (d.time - last.time > 60 || d.side !== last.side)) flush();
      cur.push(d);
    }
    flush();
  }
  return out;
}

// --------------------------------------------------------------------------------------------
// pieces

function Streak({ days, todayK }: { days: Day[]; todayK: number }) {
  // only days with closed trades count; weekends / idle days don't break a streak
  const traded = [...days].filter((d) => d.trades > 0).sort((a, b) => a.day - b.day);
  let best = 0;
  let run = 0;
  for (const d of traded) {
    run = d.net > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  // current streak: today counts only once it is in profit; a red "so far" today doesn't break it yet
  let cur = 0;
  for (let i = traded.length - 1; i >= 0; i--) {
    const d = traded[i];
    if (d.day === todayK && d.net <= 0) continue;
    if (d.net > 0) cur++;
    else break;
  }
  const green = traded.filter((d) => d.net > 0).length;
  const flames = Math.min(cur, 10);
  const msg =
    cur === 0
      ? "A green day starts a new streak"
      : cur >= best && cur > 1
        ? "This is your best streak ever!"
        : cur >= 3
          ? "On fire, keep it going"
          : "Good start, keep stacking green days";

  return (
    <Panel className="card-glow relative overflow-hidden p-5">
      <div className="text-xs font-semibold uppercase tracking-wider text-muted">Profit streak</div>
      <div className="mt-2 flex items-end gap-3">
        <span className="num text-5xl font-extrabold leading-none">{cur}</span>
        <span className="pb-1 text-sm text-muted">{cur === 1 ? "day" : "days"} in profit in a row</span>
      </div>
      <div className="mt-3 h-6 text-xl tracking-wider">{cur > 0 ? "🔥".repeat(flames) + (cur > flames ? " +" : "") : "🌱"}</div>
      <div className="mt-1 text-sm font-semibold text-accent">{msg}</div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-panel-2 p-3">
          <div className="text-xs text-muted">Best streak</div>
          <div className="num font-bold">🏆 {best} days</div>
        </div>
        <div className="rounded-xl bg-panel-2 p-3">
          <div className="text-xs text-muted">Green days</div>
          <div className="num font-bold">
            {green} / {traded.length}
          </div>
        </div>
      </div>
    </Panel>
  );
}

interface Period {
  label: string;
  from: number;
  to: number;
}

function summarize(days: Day[], p: Period) {
  const ds = days.filter((d) => d.day >= p.from && d.day <= p.to && d.trades > 0);
  const net = ds.reduce((t, d) => t + d.net, 0);
  const trades = ds.reduce((t, d) => t + d.trades, 0);
  const best = ds.reduce<Day | null>((m, d) => (!m || d.net > m.net ? d : m), null);
  return { net, trades, n: ds.length, green: ds.filter((d) => d.net > 0).length, best };
}

function SummaryCard({ title, cur, prev, prevLabel, currency }: { title: string; cur: ReturnType<typeof summarize>; prev: ReturnType<typeof summarize>; prevLabel: string; currency: string }) {
  const diff = cur.net - prev.net;
  const pct = prev.net !== 0 ? (diff / Math.abs(prev.net)) * 100 : null;
  const up = diff >= 0;
  return (
    <Panel className="p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</div>
        {prev.n > 0 && (
          <span className={`num rounded-full px-2 py-0.5 text-[11px] font-bold ${up ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>
            {up ? "▲" : "▼"} {pct === null ? money(diff, currency) : `${fmt(Math.abs(pct), 0)}%`}
          </span>
        )}
      </div>
      <div className={`num mt-2 text-2xl font-extrabold ${pnlClass(cur.net)}`}>{money(cur.net, currency)}</div>
      <div className="num mt-0.5 text-xs text-muted">
        vs {money(prev.net, currency)} {prevLabel}
      </div>
      <div className="num mt-4 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-muted">Trades</div>
          <div className="font-semibold">{cur.trades.toLocaleString("en-US")}</div>
        </div>
        <div>
          <div className="text-muted">Green days</div>
          <div className="font-semibold">
            {cur.green}/{cur.n}
          </div>
        </div>
        <div>
          <div className="text-muted">Best day</div>
          <div className="font-semibold">{cur.best ? `${keyLabel(cur.best.day).slice(0, 5)}` : "—"}</div>
        </div>
      </div>
    </Panel>
  );
}

function Heatmap({ days, todayK, currency }: { days: Day[]; todayK: number; currency: string }) {
  const [ym, setYm] = useState(() => Math.floor(todayK / 100)); // yyyymm
  const [sel, setSel] = useState<number | null>(null);
  const byDay = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const y = Math.floor(ym / 100);
  const m = ym % 100;
  const first = ym * 100 + 1;
  const nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(k2ms(first)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: nDays }, (_, i) => first + i)];
  while (cells.length % 7) cells.push(null);
  const inMonth = days.filter((d) => Math.floor(d.day / 100) === ym && d.trades > 0);
  const maxAbs = Math.max(1, ...inMonth.map((d) => Math.abs(d.net)));
  const total = inMonth.reduce((t, d) => t + d.net, 0);
  const minYm = days.length ? Math.floor(Math.min(...days.map((d) => d.day)) / 100) : ym;
  const maxYm = Math.floor(todayK / 100);
  const step = (dir: number) => {
    let ny = y;
    let nm = m + dir;
    if (nm < 1) (nm = 12), ny--;
    if (nm > 12) (nm = 1), ny++;
    setYm(ny * 100 + nm);
    setSel(null);
  };
  const sd = sel !== null ? byDay.get(sel) : undefined;

  return (
    <Panel className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Profit calendar</h3>
          <p className="text-xs text-muted">Each day coloured by realized P/L (trading day ends 03:30 IST). Tap a day for details.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={ym <= minYm} onClick={() => step(-1)} className="grid h-8 w-8 place-items-center rounded-lg bg-panel-2 text-muted hover:text-ink disabled:opacity-30">
            ◀
          </button>
          <div className="min-w-[130px] text-center text-sm font-semibold">
            {MONTHS[m - 1]} {y}
          </div>
          <button type="button" disabled={ym >= maxYm} onClick={() => step(1)} className="grid h-8 w-8 place-items-center rounded-lg bg-panel-2 text-muted hover:text-ink disabled:opacity-30">
            ▶
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-dim">
        {WD.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1.5">
        {cells.map((k, i) => {
          if (k === null) return <div key={i} />;
          const d = byDay.get(k);
          const has = !!d && d.trades > 0;
          const a = has ? 18 + Math.round((Math.abs(d!.net) / maxAbs) * 62) : 0;
          const bg = has ? `color-mix(in srgb, var(--color-${d!.net >= 0 ? "up" : "down"}) ${a}%, var(--color-panel-2))` : undefined;
          const future = k > todayK;
          return (
            <button
              key={i}
              type="button"
              disabled={!has}
              onClick={() => setSel(sel === k ? null : k)}
              style={{ background: bg }}
              className={`relative flex aspect-square min-h-11 flex-col items-center justify-center rounded-lg text-xs transition sm:aspect-[4/3] ${
                has ? "hover:brightness-125" : future ? "bg-panel/40 text-dim/50" : "bg-panel-2/60 text-dim"
              } ${sel === k ? "ring-2 ring-ink" : ""} ${k === todayK ? "outline outline-1 outline-accent" : ""}`}
            >
              <span className={`text-[11px] ${has ? "font-semibold text-ink/80" : ""}`}>{k % 100}</span>
              {has && <span className="num hidden text-[11px] font-bold text-ink sm:block">{compact(d!.net)}</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 text-muted">
          Loss
          {[70, 35].map((p) => (
            <span key={p} className="h-3 w-3 rounded" style={{ background: `color-mix(in srgb, var(--color-down) ${p}%, var(--color-panel-2))` }} />
          ))}
          <span className="h-3 w-3 rounded bg-panel-2" />
          {[35, 70].map((p) => (
            <span key={p} className="h-3 w-3 rounded" style={{ background: `color-mix(in srgb, var(--color-up) ${p}%, var(--color-panel-2))` }} />
          ))}
          Profit
        </div>
        <div className="text-muted">
          Month total <b className={`num ${pnlClass(total)}`}>{money(total, currency)}</b> · {inMonth.filter((d) => d.net > 0).length} green /{" "}
          {inMonth.length} days
        </div>
      </div>

      {sd && (
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-panel-2 p-4 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted">Day</div>
            <div className="num font-semibold">{keyLabel(sd.day)}</div>
          </div>
          <div>
            <div className="text-xs text-muted">Realized P/L</div>
            <div className={`num font-bold ${pnlClass(sd.net)}`}>{money(sd.net, currency)}</div>
          </div>
          <div>
            <div className="text-xs text-muted">Closed trades</div>
            <div className="num font-semibold">{sd.trades.toLocaleString("en-US")}</div>
          </div>
          <div>
            <div className="text-xs text-muted">Balance at close</div>
            <div className="num font-semibold">{sd.balance === undefined ? "—" : money(sd.balance, currency).replace("+", "")}</div>
          </div>
        </div>
      )}
    </Panel>
  );
}

const LB_RANGES = [
  { id: 1, label: "Today" },
  { id: 7, label: "7 days" },
  { id: 30, label: "30 days" },
];

function Leaderboard({ days, todayK, currency }: { days: Day[]; todayK: number; currency: string }) {
  const [span, setSpan] = useState(7);
  const fromK = addDays(todayK, -(span - 1));
  const keys = useMemo(
    () => days.filter((d) => d.trades > 0 && d.day >= fromK && d.day <= todayK).map((d) => d.day).sort((a, b) => b - a),
    [days, fromK, todayK]
  );
  const { deals, progress } = useDeals(keys, todayK);
  const baskets = useMemo(() => (deals ? toBaskets(deals) : []), [deals]);
  const sorted = [...baskets].sort((a, b) => b.net - a.net);
  const best = sorted.slice(0, 5);
  const worst = sorted.slice(-5).reverse().filter((b) => !best.includes(b));
  const tpRate = baskets.length ? (baskets.filter((b) => b.net > 0).length / baskets.length) * 100 : null;
  const ist = (t: number) => {
    const iso = new Date(toIst(t) * 1000).toISOString();
    return `${iso.slice(8, 10)}-${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
  };
  const dur = (b: Basket) => {
    const s = b.end - b.start;
    return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${fmt(s / 3600, 1)}h`;
  };

  const Row = ({ b, i, good }: { b: Basket; i: number; good: boolean }) => (
    <div className="flex items-center gap-3 rounded-xl bg-panel-2 px-3 py-2.5">
      <span className={`num w-6 text-center text-sm font-extrabold ${good ? "text-accent" : "text-down"}`}>{good && i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>
      <PairIcon symbol={b.symbol} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          {b.symbol}
          <span className={`rounded px-1 text-[10px] font-bold ${b.side === "buy" ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{b.side.toUpperCase()}</span>
          <span className="rounded bg-panel-3 px-1 text-[10px] font-bold text-muted">{b.exit}</span>
        </div>
        <div className="num truncate text-[11px] text-muted">
          {ist(b.end)} IST · {b.n} pos · {fmt(b.lots, 2)} lot · {dur(b)}
        </div>
      </div>
      <span className={`num text-sm font-bold ${pnlClass(b.net)}`}>{money(b.net, currency)}</span>
    </div>
  );

  return (
    <Panel className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Basket leaderboard</h3>
          <p className="text-xs text-muted">Basket = closes of one pair, same direction, under 60 s apart</p>
        </div>
        <div className="flex rounded-xl bg-panel-2 p-1 text-xs font-semibold">
          {LB_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSpan(r.id)}
              className={`rounded-lg px-3 py-1.5 transition ${span === r.id ? "bg-panel-3 text-ink" : "text-muted hover:text-ink"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!deals ? (
        <div className="py-10 text-center text-sm text-muted">
          Loading baskets… {keys.length > 1 ? `${Math.round(progress * 100)}%` : ""}
          <div className="mx-auto mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-panel-2">
            <div className="h-full bg-accent transition-all" style={{ width: `${Math.max(5, progress * 100)}%` }} />
          </div>
        </div>
      ) : baskets.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted">No closed baskets in this period</div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-panel-2 p-3">
              <div className="text-xs text-muted">Baskets</div>
              <div className="num font-bold">{baskets.length.toLocaleString("en-US")}</div>
            </div>
            <div className="rounded-xl bg-panel-2 p-3">
              <div className="text-xs text-muted">In profit</div>
              <div className="num font-bold">{tpRate === null ? "—" : `${fmt(tpRate, 0)}%`}</div>
            </div>
            <div className="rounded-xl bg-panel-2 p-3">
              <div className="text-xs text-muted">Avg basket</div>
              <div className={`num font-bold ${pnlClass(baskets.reduce((t, b) => t + b.net, 0))}`}>
                {money(baskets.reduce((t, b) => t + b.net, 0) / baskets.length, currency)}
              </div>
            </div>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent">🏆 Best baskets</div>
              <div className="flex flex-col gap-2">
                {best.map((b, i) => (
                  <Row key={`${b.symbol}${b.start}`} b={b} i={i} good />
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-down">Worst baskets</div>
              <div className="flex flex-col gap-2">
                {worst.length ? (
                  worst.map((b, i) => <Row key={`${b.symbol}${b.start}`} b={b} i={i} good={false} />)
                ) : (
                  <div className="text-sm text-muted">—</div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </Panel>
  );
}

// --------------------------------------------------------------------------------------------

export default function Insights({ serverNow, all, err, currency }: { serverNow: number; all: HistoryData | null; err: string | null; currency: string }) {
  const days = all?.days ?? null;
  const todayK = +toKey(serverDay(serverNow));
  if (err && !days) return <Panel className="p-5 text-sm text-down">{err}</Panel>;
  if (!days) return <Panel className="p-10 text-center text-sm text-muted">Loading insights…</Panel>;

  const wk = weekStart(todayK);
  const thisWeek = { label: "This week", from: wk, to: todayK };
  const lastWeek = { label: "Last week", from: addDays(wk, -7), to: addDays(wk, -1) };
  const mStart = Math.floor(todayK / 100) * 100 + 1;
  const pmEnd = addDays(mStart, -1);
  const pmStart = Math.floor(pmEnd / 100) * 100 + 1;

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Streak days={days} todayK={todayK} />
        <SummaryCard title="This week" cur={summarize(days, thisWeek)} prev={summarize(days, lastWeek)} prevLabel="last week" currency={currency} />
        <SummaryCard
          title={`This month · ${MONTHS[(Math.floor(todayK / 100) % 100) - 1].slice(0, 3)}`}
          cur={summarize(days, { label: "", from: mStart, to: todayK })}
          prev={summarize(days, { label: "", from: pmStart, to: pmEnd })}
          prevLabel="last month"
          currency={currency}
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-5">
        <div className="xl:col-span-2">
          <Heatmap days={days} todayK={todayK} currency={currency} />
        </div>
        <div className="xl:col-span-3">
          <Leaderboard days={days} todayK={todayK} currency={currency} />
        </div>
      </div>
    </div>
  );
}
