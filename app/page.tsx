"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CommandRequest, StateResponse } from "@/lib/types";
import { fetchState, fmt, money, pnlClass, postCommand, setServerClock } from "@/lib/client";
import { toKey, serverDay, useAllTime, useHistory, useRange } from "@/lib/useHistory";
import { badgesOf, funStats, useBadgeUnlocks } from "@/components/Fun";
import { ConfirmDialog, Panel, Toasts, type Toast } from "@/components/ui";
import SymbolCard from "@/components/SymbolCard";
import { PositionsTable } from "@/components/Tables";
import History from "@/components/History";
import Analytics from "@/components/Analytics";
import Dashboard from "@/components/Dashboard";
import Insights from "@/components/Insights";
import { Confetti, useMilestones } from "@/components/Celebrate";
import RangePicker from "@/components/RangePicker";
import { PairIcon } from "@/components/PairIcon";
import { PROP_ACCOUNTS } from "@/components/PropPanel";
import { playBasketLoss, playBasketWin, playLotOpen, playPositionClose, unlockSound } from "@/lib/sound";
type Tab = "dashboard" | "pairs" | "positions" | "history" | "analytics" | "insights";

const NAV: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "dashboard", label: "Dashboard", icon: <Ico d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" /> },
  { id: "pairs", label: "Pairs & controls", icon: <Ico d="M4 7h16M4 12h10M4 17h7M18 14l3 3-3 3" /> },
  { id: "positions", label: "Open positions", icon: <Ico d="M3 12h4l3-8 4 16 3-8h4" /> },
  { id: "history", label: "History", icon: <Ico d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3" /> },
  { id: "analytics", label: "Analytics", icon: <Ico d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
  { id: "insights", label: "Insights", icon: <Ico d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.6.7-2.7 1.5-3.5.2 1.2.9 2 1.8 2.2C11 8 11 5.5 12 3zM5 21h14" /> },
];

const MOBILE_NAV: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "dashboard", label: "Home", icon: <Ico d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /> },
  { id: "history", label: "History", icon: <Ico d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3" /> },
  { id: "pairs", label: "Pairs", icon: <Ico d="M4 7h16M4 12h10M4 17h7M18 14l3 3-3 3" /> },
  { id: "analytics", label: "Analytics", icon: <Ico d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
  { id: "positions", label: "Positions", icon: <Ico d="M3 12h4l3-8 4 16 3-8h4" /> },
];

const TITLES: Record<Tab, { kicker: string; title: string }> = {
  dashboard: { kicker: "Your account at a glance, live", title: "Overview" },
  pairs: { kicker: "Mode, direction and EA settings", title: "Pairs & controls" },
  positions: { kicker: "All positions open right now", title: "Open positions" },
  history: { kicker: "Closed trades for any date", title: "History" },
  analytics: { kicker: "Performance, charts and ratios", title: "Analytics" },
  insights: { kicker: "Streaks, calendar and your best baskets", title: "Insights" },
};

function Ico({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

function Dot({ ok }: { ok: boolean }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-accent shadow-[0_0_8px] shadow-accent/70" : "bg-down"}`} />;
}

export default function Page() {
  const [res, setRes] = useState<StateResponse | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [askCloseAll, setAskCloseAll] = useState(false);
  const [tab, setTabState] = useState<Tab>("dashboard");
  const cancelCloseAll = useCallback(() => setAskCloseAll(false), []);
  const inFlight = useRef(false);
  const hadData = useRef(false);
  const [fail, setFail] = useState<{ since: number; msg: string; long: boolean } | null>(null);
  const [, forceTick] = useState(0);
  useEffect(() => {
    // re-render once a second while failing, so the "reconnecting for Ns" text counts up
    if (!fail) return;
    const t = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [fail]);
  const toastId = useRef(1);

  useEffect(() => {
    try {
      const t = localStorage.getItem("drea-tab") as Tab | null;
      if (t && NAV.some((n) => n.id === t)) setTabState(t);
    } catch {
      /* storage blocked */
    }
  }, []);
  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    try {
      localStorage.setItem("drea-tab", t);
    } catch {
      /* ignore */
    }
  }, []);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    let r: StateResponse;
    try {
      r = await fetchState();
    } catch (e) {
      r = { ok: false, error: (e as Error).message }; // network: laptop asleep, Wi-Fi switch, Tailscale reconnect
    } finally {
      inFlight.current = false;
    }
    if (r.ok) {
      hadData.current = true;
      setRes(r);
      setFail(null);
    } else {
      // keep showing the last good data through short glitches instead of blanking the page
      if (!hadData.current) setRes(r);
      setFail((f) => {
        if (!f) return { since: Date.now(), msg: r.error ?? "unknown error", long: false };
        if (!f.long && Date.now() - f.since > 60000) return { ...f, long: true };
        return f;
      });
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 250); // bridge writes state every 100 ms
    // reconnect at once when the laptop wakes up / the tab comes back / the network returns
    const now = () => document.visibilityState === "visible" && load();
    window.addEventListener("online", now);
    window.addEventListener("focus", now);
    document.addEventListener("visibilitychange", now);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", now);
      window.removeEventListener("focus", now);
      document.removeEventListener("visibilitychange", now);
    };
  }, [load]);

  const send = useCallback(
    async (c: CommandRequest) => {
      const r = await postCommand(c);
      const id = toastId.current++;
      setToasts((t) => [...t, { id, ok: r.ok, msg: r.msg }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), r.ok ? 4000 : 9000);
      load();
      return r;
    },
    [load]
  );

  const s = res?.state;
  if (s) setServerClock(s.serverTime); // keep IST conversion in step with the broker clock
  const acc = s?.account;
  const cur = acc?.currency ?? "USD";

  // ---- basket-close sound: new exits whose broker comment is "[tp ...]" ----
  // TP sound is always on. Browsers only allow audio after the first click/tap/key on the page,
  // so unlock it on the first interaction and show a small hint until then.
  const [soundReady, setSoundReady] = useState(false);
  const seenDeals = useRef<Set<number> | null>(null);
  const tpGroups = useRef<Record<string, { net: number; n: number; last: number }>>({});
  useEffect(() => {
    const unlock = async () => {
      setSoundReady(await unlockSound());
    };
    unlock();
    const evs = ["pointerdown", "keydown", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, unlock, { passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, unlock));
  }, []);
  useEffect(() => {
    const closed = s?.today.closed;
    if (!closed) return;
    if (!seenDeals.current) {
      seenDeals.current = new Set(closed.map((d) => d.deal)); // never replay old closes on page load
      return;
    }
    for (const d of closed) {
      if (seenDeals.current.has(d.deal)) continue;
      seenDeals.current.add(d.deal);
      if (!/^\[tp/i.test(d.comment)) {
        // every non-TP close (SL hit / trailing stop / manual): one ding per closed position
        sndQueue.current.push(() => playPositionClose(d.net >= 0));
        continue;
      }
      const g = (tpGroups.current[d.symbol] ??= { net: 0, n: 0, last: 0 });
      g.net += d.net;
      g.n += 1;
      g.last = Date.now();
    }
  }, [s?.today.closed]);
  // ---- trailing (PYR) lot opened: new position tickets with comment "DREA|PYR" ----
  const seenTickets = useRef<Set<number> | null>(null);
  const sndQueue = useRef<(() => void)[]>([]);
  useEffect(() => {
    const pos = s?.positions;
    if (!pos) return;
    if (!seenTickets.current) {
      seenTickets.current = new Set(pos.map((p) => p.ticket)); // no sound for lots already open at page load
      return;
    }
    for (const p of pos) {
      if (seenTickets.current.has(p.ticket)) continue;
      seenTickets.current.add(p.ticket);
      if (p.ours && /PYR/i.test(p.comment)) sndQueue.current.push(playLotOpen);
    }
  }, [s?.positions]);
  useEffect(() => {
    // play queued sounds one by one (0.45 s apart) so a burst of closes is heard as separate dings
    const t = setInterval(() => sndQueue.current.shift()?.(), 450);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    // a basket closes as a burst of exits: announce once the burst has been quiet for 2.5 s
    const t = setInterval(() => {
      for (const [sym, g] of Object.entries(tpGroups.current)) {
        if (Date.now() - g.last < 2500) continue;
        delete tpGroups.current[sym];
        if (g.net >= 0) playBasketWin();
        else playBasketLoss();
        const id = toastId.current++;
        const msg = `🎯 ${sym} basket closed at TP · ${money(g.net, cur)} · ${g.n} position${g.n > 1 ? "s" : ""}`;
        setToasts((x) => [...x, { id, ok: g.net >= 0, msg }]);
        setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 12000);
      }
    }, 500);
    return () => clearInterval(t);
  }, [cur]);
  const serverNow = s?.serverTime ?? Math.floor(Date.now() / 1000);
  const todayK = toKey(serverDay(serverNow));

  // history: today (dashboard) + chosen range (history / analytics)
  const range = useRange(serverNow);
  const todayHist = useHistory(todayK, todayK, todayK, !!s);
  const rangeHist = useHistory(range.fromK, range.toK, todayK, !!s && (tab === "history" || tab === "analytics"));

  // drawdown = floating loss vs balance (equity also holds broker credit/bonus)
  const ddPct = s?.today.ddPct ?? (acc && acc.balance > 0 ? (Math.max(0, -acc.profit) / acc.balance) * 100 : 0);
  const digits: Record<string, number> = {};
  s?.symbols.forEach((x) => (digits[x.symbol] = x.digits));
  const failSec = fail ? Math.round((Date.now() - fail.since) / 1000) : 0;
  const live = !!res?.ok && !res?.stale && !fail;
  const ours = (s?.positions ?? []).filter((p) => p.ours);
  const oursBySym = Object.entries(
    ours.reduce<Record<string, { n: number; lots: number; pl: number }>>((m, p) => {
      const r = (m[p.symbol] ??= { n: 0, lots: 0, pl: 0 });
      r.n += 1;
      r.lots += p.volume;
      r.pl += p.profit + p.swap;
      return m;
    }, {})
  );
  const oursPl = oursBySym.reduce((t, [, r]) => t + r.pl, 0);
  const eaSyms = new Set(s?.symbols.map((x) => x.symbol) ?? []);
  const orphans = [...new Set((s?.positions ?? []).filter((p) => p.ours && !eaSyms.has(p.symbol)).map((p) => p.symbol))];
  const head = TITLES[tab];
  const allTime = useAllTime(serverNow, !!s, acc?.login);
  const eq = acc?.equity ?? 0;
  const fun = useMemo(() => (allTime.data ? funStats(allTime.data, +todayK, eq) : null), [allTime.data, todayK, eq]);
  const badges = useMemo(() => (fun ? badgesOf(fun) : null), [fun]);
  const badgeEvent = useBadgeUnlocks(acc?.login, badges);
  const monthNet = (allTime.data?.days ?? []).filter((d) => Math.floor(d.day / 100) === Math.floor(+todayK / 100)).reduce((t, d) => t + d.net, 0);
  const milestone = useMilestones(acc?.login, live && s?.terminal.connected ? acc?.equity : undefined, +todayK);

  return (
    <div className="flex min-h-screen">
      {/* sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r lg:flex border-line bg-sidebar px-4 py-5">

        <nav className="flex flex-col gap-1">
          {NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setTab(n.id)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                tab === n.id ? "bg-panel-2 text-ink" : "text-muted hover:bg-panel hover:text-ink"
              }`}
            >
              <span className={tab === n.id ? "text-accent" : ""}>{n.icon}</span>
              {n.label}
              {n.id === "positions" && ours.length > 0 && (
                <span className="num ml-auto rounded-full bg-panel-3 px-2 text-[11px] text-ink">{ours.length}</span>
              )}
            </button>
          ))}
        </nav>

        {s && s.symbols.length > 0 && (
          <div className="mt-6">
            <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-dim">Pairs</div>
            <div className="flex flex-col gap-0.5">
              {s.symbols.map((x) => (
                <button
                  key={x.symbol}
                  type="button"
                  onClick={() => setTab("pairs")}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-panel hover:text-ink"
                >
                  <PairIcon symbol={x.symbol} size={20} />
                  <span>{x.symbol}</span>
                  <span className={`num ml-auto text-xs ${pnlClass(x.floating)}`}>{money(x.floating, cur)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto rounded-2xl border border-line bg-panel p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted">Bridge</span>
            <span className="flex items-center gap-1.5">
              <Dot ok={live} /> {live ? "Live" : fail && hadData.current ? `Reconnecting ${failSec}s` : res?.ok ? `Stalled ${res.ageSec}s` : "Offline"}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="text-muted">Broker</span>
            <span className="flex items-center gap-1.5">
              <Dot ok={!!s?.terminal.connected} /> {s ? (s.terminal.connected ? `${fmt(s.terminal.pingMs, 0)} ms` : "Disconnected") : "—"}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="text-muted">Algo Trading</span>
            <span className={`font-bold ${s?.terminal.algo ? "text-accent" : "text-warn"}`}>{s ? (s.terminal.algo ? "ON" : "OFF") : "—"}</span>
          </div>
          <div className={`mt-2.5 rounded-lg px-2.5 py-1.5 font-semibold ${soundReady ? "bg-accent/15 text-accent" : "bg-warn/15 text-warn"}`}>
            {soundReady ? "🔔 Sound ON (TP, trailing lot, SL close)" : "🔔 Click anywhere once to enable sound"}
          </div>
        </div>
      </aside>

      {/* main */}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 hidden items-center lg:flex justify-between gap-4 border-b border-line bg-bg/85 px-8 py-3 backdrop-blur">
          <div className="flex min-w-0 items-center gap-3 text-sm">
            {acc ? (
              <>
                <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${acc.type === "real" ? "bg-down/15 text-down" : "bg-violet/20 text-violet"}`}>
                  {PROP_ACCOUNTS[acc.login] ? `PROP · ${PROP_ACCOUNTS[acc.login].firm}` : acc.type.toUpperCase()}
                </span>
                <span className="truncate font-semibold">{acc.name}</span>
                <span className="truncate text-muted">
                  #{acc.login} · {acc.server} · 1:{acc.leverage}
                </span>
              </>
            ) : (
              <span className="text-muted">Connecting to MT5…</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {acc && (
              <div className="hidden items-center gap-4 text-xs lg:flex">
                <span className="text-muted">
                  Balance <b className="num text-ink">{money(acc.balance, cur).replace("+", "")}</b>
                </span>
                <span className="text-muted">
                  Equity <b className="num text-ink">{money(acc.equity, cur).replace("+", "")}</b>
                </span>
              </div>
            )}
            <button
              type="button"
              disabled={ours.length === 0}
              onClick={() => setAskCloseAll(true)}
              className="rounded-xl border border-down/50 px-3 py-2 text-xs font-bold text-down transition hover:bg-down/10 disabled:opacity-40"
            >
              ⚠ Emergency: close all
            </button>
          </div>
        </header>

        {/* mobile top bar */}
        <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Dot ok={live && !!s?.terminal.connected} />
            {acc ? (
              <span className="truncate text-muted">
                <span className={acc.type === "real" ? "font-bold text-down" : "font-bold text-violet"}>
                  {PROP_ACCOUNTS[acc.login] ? `PROP · ${PROP_ACCOUNTS[acc.login].firm}` : acc.type.toUpperCase()}
                </span> · #
                {acc.login} · Algo{" "}
                <b className={s?.terminal.algo ? "text-accent" : "text-warn"}>{s?.terminal.algo ? "ON" : "OFF"}</b>
              </span>
            ) : (
              <span className="text-muted">Connecting…</span>
            )}
          </div>
          <button
            type="button"
            disabled={ours.length === 0}
            onClick={() => setAskCloseAll(true)}
            className="shrink-0 rounded-full border border-down/50 px-3 py-1.5 text-[11px] font-bold text-down disabled:opacity-40"
          >
            ⚠ Close all
          </button>
        </div>

        <main className="mx-auto max-w-[1500px] px-4 pb-32 pt-4 lg:px-8 lg:py-6">
          <div className={`mb-5 flex-wrap items-end justify-between gap-4 lg:mb-6 ${tab === "dashboard" ? "hidden lg:flex" : "flex"}`}>
            <div>
              <p className="text-sm text-muted">{head.kicker}</p>
              <h1 className="text-2xl font-bold leading-tight tracking-tight lg:text-[32px]">{head.title}</h1>
            </div>
            {(tab === "history" || tab === "analytics") && <RangePicker r={range} loading={rangeHist.loading} />}
          </div>

          {fail && hadData.current && failSec >= 3 && (
            <Panel className={`mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm ${fail.long ? "border-down/40" : "border-warn/40"}`}>
              <span className={`inline-block h-2 w-2 animate-pulse rounded-full ${fail.long ? "bg-down" : "bg-warn"}`} />
              <b className={fail.long ? "text-down" : "text-warn"}>{fail.long ? "Connection lost" : "Reconnecting…"}</b>
              <span className="text-muted">
                {fail.long
                  ? `No response for ${failSec}s. Check the internet / Tailscale on this device. Numbers below are from ${failSec}s ago.`
                  : `Network blip for ${failSec}s, retrying. Showing the last data.`}
              </span>
            </Panel>
          )}
          {!res?.ok && res && (
            <Panel className="mb-5 border-down/40 p-4">
              <div className="font-semibold text-down">No data from MT5</div>
              <div className="mt-1 text-sm text-muted">{res.error}</div>
              <ol className="mt-2 list-decimal pl-5 text-sm text-muted">
                <li>Is MT5 open and DREA_Bridge running under Navigator → Services?</li>
                <li>Is MT5_FILES_DIR in .env.local the right path? (see README)</li>
              </ol>
            </Panel>
          )}
          {orphans.length > 0 && (
            <Panel className="mb-5 border-warn/40 p-4 text-sm">
              <div className="font-semibold text-warn">⚠ DREA positions without an EA: {orphans.join(", ")}</div>
              <div className="mt-1 text-muted">
                These pairs have open positions but no EA is running on a chart, so there is no recovery, pyramiding or
                trailing. Open that pair's chart and attach the EA, or close the positions.
              </div>
            </Panel>
          )}

          {s && tab === "dashboard" && <Dashboard s={s} today={todayHist.data} ddPct={ddPct} goTo={setTab} fun={fun} monthNet={monthNet} dayK={+todayK} all={allTime.data} />}

          {s && tab === "pairs" && (
            <>
              {s.symbols.length === 0 && (
                <Panel className="p-5 text-sm text-muted">No EA is running. Is DirectionalRecoveryEA attached to the charts?</Panel>
              )}
              <div className="grid gap-4 xl:grid-cols-2">
                {s.symbols.map((x) => (
                  <SymbolCard key={x.symbol} sym={x} send={send} currency={cur} manualOnly={false} />
                ))}
              </div>
            </>
          )}

          {s && tab === "positions" && <PositionsTable positions={s.positions} digits={digits} currency={cur} send={send} />}

          {s && tab === "history" && (
            <History data={rangeHist.data} err={rangeHist.err} multiDay={range.multiDay} digits={digits} currency={cur} />
          )}

          {(tab === "analytics" || tab === "insights") && (
            <div className="mb-4 flex rounded-xl bg-panel p-1 text-sm font-semibold lg:hidden">
              {(["analytics", "insights"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`flex-1 rounded-lg py-2 transition ${tab === t ? "bg-panel-3 text-ink" : "text-muted"}`}
                >
                  {t === "analytics" ? "Analytics" : "🔥 Insights"}
                </button>
              ))}
            </div>
          )}

          {s && tab === "insights" && <Insights serverNow={serverNow} all={allTime.data} err={allTime.err} currency={cur} />}

          {s && tab === "analytics" && <Analytics data={rangeHist.data} err={rangeHist.err} multiDay={range.multiDay} currency={cur} />}

          <footer className="mt-10 text-center text-[11px] text-dim">
            Private dashboard · refreshes every 0.25 s · Close buttons close real trades
          </footer>
        </main>
      </div>

      <ConfirmDialog
        open={askCloseAll}
        title="⚠ Are you sure you want to close all?"
        confirmLabel="Yes, close all"
        onCancel={cancelCloseAll}
        onConfirm={async () => {
          setAskCloseAll(false);
          await send({ action: "close_all" });
        }}
      >
        <p className="text-muted">
          This closes every DREA position on the <b className="text-ink">REAL account</b> at market price right now and sets every pair to{" "}
          <b className="text-ink">HALT</b> (no new trades). This cannot be undone.
        </p>
        <table className="num mt-3 w-full text-xs">
          <thead className="text-muted">
            <tr>
              <th className="py-1 text-left font-medium">Pair</th>
              <th className="py-1 text-right font-medium">Positions</th>
              <th className="py-1 text-right font-medium">Lots</th>
              <th className="py-1 text-right font-medium">P/L</th>
            </tr>
          </thead>
          <tbody>
            {oursBySym.map(([sym, r]) => (
              <tr key={sym} className="border-t border-line">
                <td className="py-1">{sym}</td>
                <td className="py-1 text-right">{r.n}</td>
                <td className="py-1 text-right">{fmt(r.lots, 2)}</td>
                <td className={`py-1 text-right ${pnlClass(r.pl)}`}>{money(r.pl, cur)}</td>
              </tr>
            ))}
            <tr className="border-t border-line font-semibold">
              <td className="py-1">Total</td>
              <td className="py-1 text-right">{ours.length}</td>
              <td className="py-1 text-right">{fmt(ours.reduce((t, p) => t + p.volume, 0), 2)}</td>
              <td className={`py-1 text-right ${pnlClass(oursPl)}`}>{money(oursPl, cur)}</td>
            </tr>
          </tbody>
        </table>
      </ConfirmDialog>

      {/* mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-sidebar/95 px-2 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end">
          {MOBILE_NAV.map((n) =>
            n.id === "pairs" ? (
              <button
                key={n.id}
                type="button"
                onClick={() => setTab(n.id)}
                className="-mt-8 flex flex-col items-center gap-1"
                aria-label={n.label}
              >
                <span
                  className={`grid h-14 w-14 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_8px_24px] shadow-accent/30 ring-4 ring-bg ${
                    tab === n.id ? "" : "opacity-90"
                  }`}
                >
                  {n.icon}
                </span>
                <span className={`text-[11px] font-semibold ${tab === n.id ? "text-ink" : "text-muted"}`}>{n.label}</span>
              </button>
            ) : (
              <button
                key={n.id}
                type="button"
                onClick={() => setTab(n.id)}
                className={`relative flex flex-col items-center gap-1 py-1 text-[11px] font-semibold ${
                  tab === n.id || (n.id === "analytics" && tab === "insights") ? "text-ink" : "text-muted"
                }`}
              >
                <span className={tab === n.id || (n.id === "analytics" && tab === "insights") ? "text-accent" : ""}>{n.icon}</span>
                {n.label}
                {n.id === "positions" && ours.length > 0 && (
                  <span className="num absolute right-3 top-0 rounded-full bg-accent px-1.5 text-[10px] font-bold text-accent-ink">{ours.length}</span>
                )}
              </button>
            )
          )}
        </div>
      </nav>

      <Confetti event={!badgeEvent ? milestone : !milestone || badgeEvent.id > milestone.id ? badgeEvent : milestone} />
      <Toasts items={toasts} onClose={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </div>
  );
}
