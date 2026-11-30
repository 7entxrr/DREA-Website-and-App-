"use client";
import type { BridgeState, HistoryData } from "@/lib/types";
import { fmt, money, pnlClass, timeServer } from "@/lib/client";
import { analyze } from "./Analytics";
import { AreaChart, HBars, Sparkline } from "./charts";
import { PairIcon, pairColor, pairName } from "./PairIcon";
import { Panel } from "./ui";
import { DailyQuote, LevelCard, ProfitThings, type FunStats } from "./Fun";
import PropPanel, { PROP_ACCOUNTS } from "./PropPanel";

const MODE = ["RUN", "FINISH", "HALT"];

/** $2,818.75 with the cents smaller, like the reference. */
function BigMoney({ v, cur, className = "" }: { v: number; cur: string; className?: string }) {
  const [whole, cents] = money(v, cur).replace("+", "").split(".");
  return (
    <span className={`num font-bold tracking-tight ${className}`}>
      {whole}
      <span className="text-[0.55em] font-semibold text-muted">.{cents ?? "00"}</span>
    </span>
  );
}

/** Rupee value at our rate: 1 USD = ₹100. Shown small next to the dollar figure. */
export const USD_INR = 100;
/** Cent accounts (USC): 1 USC = ₹1 (100 cents = $1 = ₹100). */
export const isCentCurrency = (cur: string) => /^us[cx]$/i.test(cur);
export const inrRate = (cur: string) => (isCentCurrency(cur) ? USD_INR / 100 : USD_INR);
function Inr({ usd, cur = "USD" }: { usd: number; cur?: string }) {
  const inr = Math.round(usd * inrRate(cur));
  return (
    <span className="num inline-flex items-center rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-sm font-semibold tracking-normal text-accent">
      ₹{inr.toLocaleString("en-IN")}
    </span>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good Morning," : h < 17 ? "Good Afternoon," : "Good Evening,";
}
const titleCase = (n: string) => n.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/* card skins for the mobile carousel: lime, lavender, then neutral */
const SKINS = [
  "bg-[linear-gradient(135deg,#d6f75e_0%,#b5e532_100%)] text-accent-ink",
  "bg-[linear-gradient(135deg,#c9c3ff_0%,#a59cf5_100%)] text-accent-ink",
  "bg-panel-2 text-ink border border-line",
];

function Trend({ v, cur }: { v: number; cur: string }) {
  const up = v >= 0;
  return (
    <span
      className={`num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
        up ? "bg-accent text-accent-ink" : "bg-down/15 text-down"
      }`}
    >
      {up ? "↗" : "↘"} {money(v, cur)}
    </span>
  );
}

function HeroCard({
  label,
  value,
  children,
  glow = "card-glow",
}: {
  label: string;
  value: React.ReactNode;
  children?: React.ReactNode;
  glow?: string;
}) {
  return (
    <Panel className={`${glow} p-5`}>
      <div className="text-sm text-muted">{label}</div>
      <div className="num mt-2 text-[28px] font-bold leading-none tracking-tight">{value}</div>
      {children && <div className="mt-3">{children}</div>}
    </Panel>
  );
}

export default function Dashboard({
  s,
  today,
  ddPct,
  goTo,
  fun,
  monthNet,
  dayK,
  all,
}: {
  s: BridgeState;
  today: HistoryData | null;
  ddPct: number;
  goTo: (tab: "pairs" | "positions" | "history" | "analytics") => void;
  fun: FunStats | null;
  monthNet: number;
  dayK: number;
  all: HistoryData | null;
}) {
  const acc = s.account;
  const cur = acc.currency;
  const copies = s.copies ?? [];
  const realizedAll = s.today.realized + copies.reduce((t, c) => t + (Number(c.realized) || 0), 0);
  const m = (v: number) => money(v, cur);
  const a = analyze(today);
  const credit = Math.max(0, acc.equity - acc.balance - acc.profit);
  const maxDD = s.today.maxDDPct ?? 0;

  // per-pair cumulative realized today (sparklines)
  const spark = new Map<string, number[]>();
  if (today) {
    const asc = [...today.deals].sort((x, y) => x.time - y.time);
    const run = new Map<string, number>();
    for (const d of asc) {
      const v = (run.get(d.symbol) ?? 0) + d.net;
      run.set(d.symbol, v);
      const arr = spark.get(d.symbol) ?? [0];
      arr.push(v);
      spark.set(d.symbol, arr);
    }
  }
  const realizedBy = new Map(today?.bySymbol.map((x) => [x.symbol, x.net]) ?? []);
  const recent = today?.deals.slice(0, 7) ?? [];

  return (
    <div className="grid grid-cols-1 gap-5">
      {/* ---------- mobile hero (phone) ---------- */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-muted">{greeting()}</p>
            <p className="text-lg font-bold">{titleCase(acc.name)}</p>
          </div>
          <span
            className={`mt-1 rounded-full px-3 py-1 text-[11px] font-bold ${
              s.terminal.algo ? "bg-accent text-accent-ink" : "bg-warn/20 text-warn"
            }`}
          >
            Algo {s.terminal.algo ? "ON" : "OFF"}
          </span>
        </div>
        <p className="mt-6 text-sm text-muted">Total equity</p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <BigMoney v={acc.equity} cur={cur} className="text-[44px] leading-tight" />
          <Inr usd={acc.equity} cur={cur} />
        </div>
        <div className="-mx-4 mt-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <span className="shrink-0 rounded-full border border-line bg-panel px-4 py-2 text-xs text-muted">
            Balance <b className="num text-ink">{m(acc.balance).replace("+", "")}</b>
          </span>
          <span className="shrink-0 rounded-full border border-line bg-panel px-4 py-2 text-xs text-muted">
            Floating <b className={`num ${pnlClass(acc.profit)}`}>{m(acc.profit)}</b>
          </span>
          <span className="shrink-0 rounded-full border border-line bg-panel px-4 py-2 text-xs text-muted">
            Today <b className={`num ${s.today.realized >= 0 ? "text-accent" : "text-down"}`}>{m(s.today.realized)}</b>
          </span>
          <span className="shrink-0 rounded-full border border-line bg-panel px-4 py-2 text-xs text-muted">
            DD <b className="num text-ink">{fmt(ddPct, 2)}%</b> · max {fmt(maxDD, 2)}%
          </span>
        </div>

        <div className="mb-3 mt-7 flex items-center justify-between">
          <h2 className="text-base font-bold">My Pairs</h2>
          <button type="button" onClick={() => goTo("pairs")} className="text-sm text-muted">
            ⊕ Controls
          </button>
        </div>
        <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
          {s.symbols.map((x, i) => {
            const r = realizedBy.get(x.symbol) ?? 0;
            const skin = SKINS[Math.min(i, SKINS.length - 1)];
            const onColor = i < 2;
            return (
              <button
                key={x.symbol}
                type="button"
                onClick={() => goTo("pairs")}
                className={`relative w-[82%] shrink-0 snap-start overflow-hidden rounded-[28px] p-5 text-left ${skin}`}
              >
                <span className="pointer-events-none absolute -bottom-16 -right-10 h-48 w-48 rounded-full bg-white/15" />
                <span className="pointer-events-none absolute -bottom-24 right-10 h-48 w-48 rounded-full bg-white/10" />
                <div className="relative flex items-center justify-between">
                  <span className="flex items-center gap-2.5">
                    <PairIcon symbol={x.symbol} size={34} />
                    <span>
                      <span className="block font-extrabold leading-tight">{x.symbol}</span>
                      <span className={`block text-[11px] ${onColor ? "opacity-70" : "text-muted"}`}>{pairName(x.symbol)}</span>
                    </span>
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      onColor ? "bg-black/85 text-accent" : x.mode === 0 ? "bg-accent text-accent-ink" : "bg-down/15 text-down"
                    }`}
                  >
                    {x.online ? MODE[x.mode] ?? "?" : "OFFLINE"}
                  </span>
                </div>
                <div className="relative mt-6 flex items-end justify-between">
                  <div>
                    <div className={`text-[11px] ${onColor ? "opacity-70" : "text-muted"}`}>Realized today</div>
                    <div className="num text-[28px] font-extrabold leading-tight">{m(r)}</div>
                  </div>
                  <div className="text-right">
                    <div className={`text-[11px] ${onColor ? "opacity-70" : "text-muted"}`}>
                      {x.sig === 1 ? "BUY" : x.sig === -1 ? "SELL" : "WAIT"} · {x.pos} pos
                    </div>
                    <div className="num text-base font-extrabold">{m(x.floating)}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* hero numbers */}
      <div className="hidden gap-4 md:grid-cols-2 lg:grid xl:grid-cols-4">
        <HeroCard
          label="Equity"
          value={
            <span className="flex flex-wrap items-baseline gap-x-2.5">
              {m(acc.equity).replace("+", "")}
              <Inr usd={acc.equity} cur={cur} />
            </span>
          }
        >
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              Balance <b className="num text-ink">{m(acc.balance).replace("+", "")}</b>
            </span>
            {credit > 0.005 && (
              <span>
                Bonus <b className="num text-ink">{m(credit).replace("+", "")}</b>
              </span>
            )}
          </div>
        </HeroCard>
        <HeroCard
          label={copies.length ? `Realized today · ${copies.length + 1} accounts` : "Realized today"}
          value={<span className={realizedAll >= 0 ? "text-accent" : "text-down"}>{m(realizedAll)}</span>}
        >
          {copies.length ? (
            <div className="space-y-0.5 text-xs text-muted">
              <div className="flex justify-between">
                <span>#{acc.login} (bot)</span>
                <b className={`num ${pnlClass(s.today.realized)}`}>{m(s.today.realized)}</b>
              </div>
              {copies.map((c) => (
                <div key={c.login} className="flex justify-between">
                  <span>
                    #{c.login} (copy){c.ageSec > 30 ? " · offline" : ""}
                  </span>
                  <b className={`num ${pnlClass(c.realized)}`}>{m(c.realized)}</b>
                </div>
              ))}
            </div>
          ) : (
            <Sparkline data={a?.curve.map((p) => p.y) ?? []} height={34} />
          )}
        </HeroCard>
        <HeroCard label="Floating P/L" value={<span className={pnlClass(acc.profit)}>{m(acc.profit)}</span>} glow="card-glow-violet">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{s.positions.length} open positions</span>
            <span>
              Margin <b className="num text-ink">{acc.margin > 0 ? `${fmt(acc.marginLevel, 0)}%` : "—"}</b>
            </span>
          </div>
        </HeroCard>
        <HeroCard label="Drawdown" value={<span className={ddPct >= 10 ? "text-warn" : ""}>{fmt(ddPct, 2)}%</span>}>
          <div className="mb-1.5 flex justify-between text-xs text-muted">
            <span>
              Max today <b className="num text-ink">{fmt(maxDD, 2)}%</b>
            </span>
            <span>
              All-time <b className="num text-ink">{fmt(s.today.maxDDAllPct ?? 0, 2)}%</b>
            </span>
          </div>
          <div className="hatch relative h-2 overflow-hidden rounded-full bg-panel-2">
            <div className="absolute inset-y-0 left-0 rounded-full bg-violet/60" style={{ width: `${Math.min(100, maxDD * 5)}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${Math.min(100, ddPct * 5)}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-dim">
            <span>0%</span>
            <span>10%</span>
            <span>20%</span>
          </div>
        </HeroCard>
      </div>

      {/* prop-firm challenge (only for accounts listed in PROP_ACCOUNTS) */}
      {PROP_ACCOUNTS[acc.login] && <PropPanel s={s} rules={PROP_ACCOUNTS[acc.login]} today={today} all={all} />}

      {/* level, badges, profit in things, thought of the day */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {fun ? <LevelCard st={fun} /> : <Panel className="p-10 text-center text-sm text-muted">Loading your level…</Panel>}
        </div>
        <div className="flex flex-col gap-4">
          <ProfitThings today={s.today.realized} month={monthNet} all={fun?.realized ?? 0} usdInr={inrRate(cur)} unit={isCentCurrency(cur) ? "1 " + cur : "$1"} />
          <DailyQuote dayK={dayK} />
        </div>
      </div>

      {/* pairs */}
      <div className="hidden lg:block">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="text-xs text-muted">Live, the EA on each pair</p>
            <h2 className="text-2xl font-bold tracking-tight">Pairs</h2>
          </div>
          <button type="button" onClick={() => goTo("pairs")} className="text-sm text-muted hover:text-ink">
            All controls →
          </button>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {s.symbols.map((x) => {
            const sig = x.sig === 1 ? "BUY" : x.sig === -1 ? "SELL" : "WAIT";
            const r = realizedBy.get(x.symbol) ?? 0;
            return (
              <button
                key={x.symbol}
                type="button"
                onClick={() => goTo("pairs")}
                className="group rounded-2xl border border-line bg-panel p-4 text-left transition hover:border-panel-3 hover:bg-panel-2"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <PairIcon symbol={x.symbol} size={40} />
                    <div>
                      <div className="font-bold">{x.symbol}</div>
                      <div className="text-xs text-muted">{pairName(x.symbol)}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      !x.online
                        ? "bg-down/15 text-down"
                        : x.mode === 0
                          ? "bg-accent text-accent-ink"
                          : x.mode === 1
                            ? "bg-warn/20 text-warn"
                            : "bg-down/15 text-down"
                    }`}
                  >
                    {x.online ? MODE[x.mode] ?? "?" : "OFFLINE"}
                  </span>
                </div>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div>
                    <div className={`num text-2xl font-bold ${r >= 0 ? "text-ink" : "text-down"}`}>{m(r)}</div>
                    <div className="text-xs text-muted">realized today</div>
                  </div>
                  <div className="w-28">
                    <Sparkline data={spark.get(x.symbol) ?? []} color={pairColor(x.symbol)} height={38} />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
                  <div>
                    <div className="text-muted">Signal</div>
                    <div className={`font-bold ${x.sig === 1 ? "text-up" : x.sig === -1 ? "text-down" : "text-muted"}`}>{sig}</div>
                  </div>
                  <div>
                    <div className="text-muted">Positions</div>
                    <div className="num font-bold">
                      {x.pos} <span className="font-normal text-muted">· {fmt(x.lots, 2)} lot</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-muted">Floating</div>
                    <div className={`num font-bold ${pnlClass(x.floating)}`}>{m(x.floating)}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* charts */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel className="card-glow p-5 xl:col-span-2">
          <div className="mb-3 flex items-start justify-between">
            <div>
              <p className="hidden text-xs text-muted sm:block">Running total of trades closed today</p>
              <h3 className="text-lg font-bold">P/L curve (today)</h3>
            </div>
            <div className="flex items-center gap-2">
              <Trend v={s.today.realized} cur={cur} />
              <button type="button" onClick={() => goTo("analytics")} className="hidden text-sm text-muted hover:text-ink sm:inline">
                Analytics →
              </button>
            </div>
          </div>
          <AreaChart
            data={a?.curve ?? []}
            height={230}
            formatY={m}
            formatX={(x) => timeServer(x).slice(0, 5)}
            emptyText={today ? "No trades closed today yet" : "Loading…"}
          />
        </Panel>
        <Panel className="p-5">
          <p className="text-xs text-muted">Which pair is earning what today</p>
          <h3 className="mb-4 text-lg font-bold">Pair-wise P/L</h3>
          <HBars bars={a?.pairBars ?? []} formatY={m} />
          {a && (
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center text-xs">
              <div>
                <div className="text-muted">Trades</div>
                <div className="num text-base font-bold">{today?.trades ?? 0}</div>
              </div>
              <div>
                <div className="text-muted">Win rate</div>
                <div className="num text-base font-bold">{a.winRate === null ? "—" : `${fmt(a.winRate, 0)}%`}</div>
              </div>
              <div>
                <div className="text-muted">Profit factor</div>
                <div className="num text-base font-bold">{a.profitFactor === null ? "—" : fmt(a.profitFactor, 2)}</div>
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* recent */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h3 className="font-bold">
            <span className="lg:hidden">Latest trades</span>
            <span className="hidden lg:inline">Recently closed trades</span>
          </h3>
          <button type="button" onClick={() => goTo("history")} className="text-sm text-muted hover:text-ink">
            See all →
          </button>
        </div>
        <ul className="lg:hidden">
          {recent.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">No trades closed today yet</li>}
          {recent.map((d) => (
            <li key={d.deal} className="flex items-center gap-3 border-t border-line/60 px-4 py-3 first:border-t-0">
              <PairIcon symbol={d.symbol} size={40} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{d.symbol}</div>
                <div className="text-xs text-muted">
                  {d.side.toUpperCase()} · {fmt(d.volume, 2)} lot · {timeServer(d.time).slice(0, 5)}
                </div>
              </div>
              <div className={`num font-bold ${d.net >= 0 ? "text-accent" : "text-down"}`}>{m(d.net)}</div>
            </li>
          ))}
        </ul>
        <table className="hidden w-full text-sm lg:table">
          <tbody>
            {recent.length === 0 && (
              <tr>
                <td className="px-5 py-8 text-center text-muted">No trades closed today yet</td>
              </tr>
            )}
            {recent.map((d) => (
              <tr key={d.deal} className="border-t border-line/60 first:border-t-0 hover:bg-white/[.02]">
                <td className="num px-5 py-2.5 text-muted">{timeServer(d.time)}</td>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <PairIcon symbol={d.symbol} size={22} />
                    {d.symbol}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${d.side === "buy" ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>
                    {d.side.toUpperCase()}
                  </span>
                </td>
                <td className="num px-3 py-2.5 text-right">{fmt(d.volume, 2)} lot</td>
                <td className={`num px-5 py-2.5 text-right font-semibold ${pnlClass(d.net)}`}>{m(d.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
