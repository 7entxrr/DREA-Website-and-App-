"use client";
import type { HistoryData } from "@/lib/types";
import { fmt, money, timeServer, toIst } from "@/lib/client";
import { dateTimeServer, keyLabel } from "@/lib/useHistory";
import { AreaChart, BarChart, Donut, HBars, type Bar, type Pt } from "./charts";
import { pairColor } from "./PairIcon";
import { Panel } from "./ui";

/** Numbers derived from a history range, shared by Dashboard and Analytics. */
export function analyze(data: HistoryData | null) {
  if (!data) return null;
  const asc = [...data.deals].sort((a, b) => a.time - b.time || a.deal - b.deal);
  let run = 0;
  const curve: Pt[] = asc.map((d) => ({ x: d.time, y: (run += d.net) }));
  if (curve.length) curve.unshift({ x: curve[0].x - 60, y: 0 });
  const wins = asc.filter((d) => d.net >= 0);
  const losses = asc.filter((d) => d.net < 0);
  const grossWin = wins.reduce((t, d) => t + d.net, 0);
  const grossLoss = -losses.reduce((t, d) => t + d.net, 0);
  const best = asc.reduce<number | null>((m, d) => (m === null || d.net > m ? d.net : m), null);
  const worst = asc.reduce<number | null>((m, d) => (m === null || d.net < m ? d.net : m), null);
  const pairBars: Bar[] = [...data.bySymbol]
    .sort((a, b) => b.net - a.net)
    .map((s) => ({ key: s.symbol, label: s.symbol, value: s.net, color: pairColor(s.symbol), sub: `${s.trades} trades` }));
  return {
    curve,
    wins: wins.length,
    losses: losses.length,
    winRate: asc.length ? (wins.length / asc.length) * 100 : null,
    avgWin: wins.length ? grossWin / wins.length : null,
    avgLoss: losses.length ? -grossLoss / losses.length : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    best,
    worst,
    pairBars,
  };
}

/** P/L per hour (single day) or per day (range). */
function periodBars(data: HistoryData, multiDay: boolean): Bar[] {
  if (multiDay) {
    // every day of the range, so empty days show as gaps instead of disappearing
    const byDay = new Map(data.days.map((d) => [d.day, d]));
    const k2d = (k: number) => {
      const s = String(k);
      return Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
    };
    const out: Bar[] = [];
    for (let t = k2d(data.from); t <= k2d(data.to) && out.length < 400; t += 86400000) {
      const k = +new Date(t).toISOString().slice(0, 10).replaceAll("-", "");
      const d = byDay.get(k);
      out.push({ key: String(k), label: keyLabel(k).slice(0, 5), value: d?.net ?? 0, sub: `${d?.trades ?? 0} trades` });
    }
    return out;
  }
  const by = new Map<number, { v: number; n: number }>();
  for (const d of data.deals) {
    const h = new Date(toIst(d.time) * 1000).getUTCHours();
    const r = by.get(h) ?? { v: 0, n: 0 };
    r.v += d.net;
    r.n += 1;
    by.set(h, r);
  }
  if (by.size === 0) return [];
  const hs = [...by.keys()];
  const lo = Math.min(...hs);
  const hi = Math.max(...hs);
  const out: Bar[] = [];
  for (let h = lo; h <= hi; h++) {
    const r = by.get(h) ?? { v: 0, n: 0 };
    out.push({ key: String(h), label: `${String(h).padStart(2, "0")}:00`, value: r.v, sub: `${r.n} trades` });
  }
  return out;
}

function Kpi({ label, value, sub, tone = "" }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <Panel className="p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`num mt-1 text-xl font-bold ${tone}`}>{value}</div>
      {sub && <div className="num mt-0.5 text-xs text-muted">{sub}</div>}
    </Panel>
  );
}

export default function Analytics({
  data,
  err,
  multiDay,
  currency,
}: {
  data: HistoryData | null;
  err: string | null;
  multiDay: boolean;
  currency: string;
}) {
  if (err) return <Panel className="p-5 text-sm text-down">{err}</Panel>;
  const a = analyze(data);
  if (!data || !a) return <Panel className="p-10 text-center text-sm text-muted">Loading analytics…</Panel>;
  const m = (v: number) => money(v, currency);
  const bal = (v: number | undefined) => (v === undefined ? "—" : money(v, currency).replace("+", ""));
  const fx = multiDay ? (x: number) => dateTimeServer(x).slice(0, 11) : (x: number) => timeServer(x).slice(0, 5);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Realized P/L" value={m(data.realized)} tone={data.realized >= 0 ? "text-accent" : "text-down"} sub={`${data.trades} closed trades`} />
        <Kpi
          label="Balance"
          value={bal(data.endBalance)}
          sub={data.startBalance === undefined ? undefined : `Start ${bal(data.startBalance)}${data.deposits ? ` · Dep ${m(data.deposits)}` : ""}`}
        />
        <Kpi label="Win rate" value={a.winRate === null ? "—" : `${fmt(a.winRate, 1)}%`} sub={`${a.wins} profit · ${a.losses} loss`} />
        <Kpi
          label="Profit factor"
          value={a.profitFactor === null ? (a.wins ? "∞" : "—") : fmt(a.profitFactor, 2)}
          sub={`Avg +${fmt(a.avgWin ?? 0, 2)} / ${fmt(a.avgLoss ?? 0, 2)}`}
        />
        <Kpi
          label="Max DD"
          value={data.maxDDPct === null ? "—" : `${fmt(data.maxDDPct, 2)}%`}
          tone={data.maxDDPct !== null && data.maxDDPct >= 10 ? "text-warn" : ""}
          sub={data.maxDDPct === null ? "No record" : `${m(-(data.maxDDUsd ?? 0))}${data.maxDDTime ? ` · ${dateTimeServer(data.maxDDTime)}` : ""}`}
        />
        <Kpi label="Best / worst trade" value={a.best === null ? "—" : m(a.best)} sub={a.worst === null ? undefined : `Worst ${m(a.worst)}`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel className="card-glow p-5 xl:col-span-2">
          <div className="mb-3 flex items-baseline justify-between">
            <div>
              <h3 className="font-semibold">Cumulative P/L</h3>
              <p className="text-xs text-muted">Running total of closed trades (IST)</p>
            </div>
            <span className={`num text-lg font-bold ${data.realized >= 0 ? "text-accent" : "text-down"}`}>{m(data.realized)}</span>
          </div>
          <AreaChart data={a.curve} height={240} formatY={m} formatX={fx} emptyText="No closed trades in this period" />
        </Panel>
        <Panel className="p-5">
          <h3 className="font-semibold">Profit vs loss trades</h3>
          <p className="mb-4 text-xs text-muted">How many trades closed in profit</p>
          <Donut
            a={a.wins}
            b={a.losses}
            aLabel="Profit"
            bLabel="Loss"
            center={a.winRate === null ? "—" : `${fmt(a.winRate, 0)}%`}
            centerSub="win rate"
          />
          <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-panel-2 p-3">
              <div className="text-xs text-muted">Avg profit</div>
              <div className="num font-semibold text-accent">{a.avgWin === null ? "—" : m(a.avgWin)}</div>
            </div>
            <div className="rounded-xl bg-panel-2 p-3">
              <div className="text-xs text-muted">Avg loss</div>
              <div className="num font-semibold text-down">{a.avgLoss === null ? "—" : m(a.avgLoss)}</div>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel className="p-5 xl:col-span-2">
          <h3 className="font-semibold">{multiDay ? "Daily P/L" : "Hourly P/L"}</h3>
          <p className="mb-3 text-xs text-muted">{multiDay ? "Realized per day" : "Net of trades closed each hour (IST)"}</p>
          <BarChart bars={periodBars(data, multiDay)} height={220} formatY={m} emptyText="No closed trades in this period" />
        </Panel>
        <Panel className="p-5">
          <h3 className="font-semibold">Pair-wise P/L</h3>
          <p className="mb-4 text-xs text-muted">Which pair is earning what</p>
          <HBars bars={a.pairBars} formatY={m} />
        </Panel>
      </div>
    </div>
  );
}
