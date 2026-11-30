"use client";
import type { BridgeState, HistoryData } from "@/lib/types";
import { fmt, money } from "@/lib/client";
import { Panel } from "./ui";

/**
 * Prop-firm challenge rules, keyed by MT5 login. The panel only shows when the
 * connected account is one of these. Numbers come from The5ers' account page.
 */
export interface PropRules {
  firm: string;
  plan: string;
  initial: number;
  /** the road: evaluation steps, then the funded account (payout), then scale-ups */
  stages: { name: string; targetPct: number; note: string }[];
  /** index into stages where the account is right now (0 = Step 1). Update by hand when the firm moves you on. */
  stage: number;
  payoutSplit: number; // % of profit you keep on the funded account
  dailyLossPct: number; // firm limit, % of initial (from the day-start reference)
  maxLossPct: number; // firm limit, % of initial (static floor)
  minProfitDays: number;
  profitDayPct: number; // a "profitable day" = closed profit >= this % of initial
  inactivityDays: number;
  // the EA's own, tighter stops (DirectionalRecoveryEA_Prop inputs)
  eaDailyStop: number; // $ below day-start reference
  eaFloor: number; // equity
  eaProfitLock: number; // $ above day-start reference
}

export const PROP_ACCOUNTS: Record<number, PropRules> = {
  26950738: {
    firm: "The5ers",
    plan: "$5K High Stakes",
    initial: 5000,
    stages: [
      { name: "Step 1", targetPct: 10, note: "Evaluation" },
      { name: "Step 2", targetPct: 5, note: "Evaluation" },
      { name: "Funded", targetPct: 10, note: "First payout" },
      { name: "Scale up $7.5K", targetPct: 10, note: "Payout + bigger account" },
    ],
    stage: 0,
    payoutSplit: 80,
    dailyLossPct: 5,
    maxLossPct: 10,
    minProfitDays: 3,
    profitDayPct: 0.5,
    inactivityDays: 30,
    eaDailyStop: 220,
    eaFloor: 4600,
    eaProfitLock: 0, // 0 = off: no daily profit cap
  },
};

function Bar({ pct, tone }: { pct: number; tone: string }) {
  return (
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel-3">
      <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

/** green -> amber -> red as the room left shrinks */
const roomTone = (leftPct: number) => (leftPct > 50 ? "bg-up" : leftPct > 25 ? "bg-warn" : "bg-down");

/** Step 1 -> Step 2 -> Funded (first payout) -> Scale up, with the current one highlighted */
function Journey({ rules, made }: { rules: PropRules; made: number }) {
  const amt = (pct: number) => (pct / 100) * rules.initial;
  return (
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {rules.stages.map((st, i) => {
        const done = i < rules.stage;
        const now = i === rules.stage;
        const locked = i > rules.stage;
        const goal = amt(st.targetPct);
        const pct = now ? Math.max(0, Math.min(100, (made / goal) * 100)) : done ? 100 : 0;
        const isPayout = st.name === "Funded";
        return (
          <div
            key={st.name}
            className={`relative rounded-xl border p-3 ${now ? "border-accent/50 bg-accent/5" : done ? "border-up/30 bg-up/5" : "border-line bg-panel-2"}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-bold ${now ? "text-accent" : done ? "text-up" : "text-muted"}`}>
                {done ? "✓ " : locked ? "🔒 " : "▶ "}
                {st.name}
              </span>
              <span className="text-[10px] text-dim">{st.note}</span>
            </div>
            <div className={`num mt-1 text-base font-extrabold ${locked ? "text-muted" : ""}`}>
              +${fmt(goal, 0)} <span className="text-[11px] font-semibold text-muted">({st.targetPct}%)</span>
            </div>
            {isPayout && (
              <div className="num text-[11px] text-muted">
                You get {rules.payoutSplit}% = <b className={locked ? "" : "text-accent"}>${fmt((goal * rules.payoutSplit) / 100, 0)}</b>
              </div>
            )}
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-3">
              <div className={`h-full rounded-full ${done ? "bg-up" : "bg-accent"}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-1 text-[10px] text-dim">
              {done ? "Passed" : now ? (made >= goal ? "Target reached" : `${fmt(pct, 0)}% done`) : isPayout ? "Starts after Step 1 + Step 2" : "Locked"}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function PropPanel({ s, rules, today, all }: { s: BridgeState; rules: PropRules; today: HistoryData | null; all: HistoryData | null }) {
  const cur = s.account.currency;
  const m = (v: number) => money(v, cur).replace("+", "");
  const eq = s.account.equity;
  const bal = s.account.balance;

  // day-start reference: balance at the start of today's server day (the firm uses the higher of balance/equity then)
  // (deposits made today, e.g. the firm funding a new account, count towards the day start)
  const ref = today?.startBalance !== undefined ? today.startBalance + Math.max(0, today.deposits ?? 0) : bal;
  const dailyLimit = (rules.dailyLossPct / 100) * rules.initial;
  const dailyFloor = ref - dailyLimit;
  const dailyRoom = eq - dailyFloor;
  const maxFloor = rules.initial * (1 - rules.maxLossPct / 100);
  const maxRoom = eq - maxFloor;
  const st = rules.stages[Math.min(rules.stage, rules.stages.length - 1)];
  const target = rules.initial * (1 + st.targetPct / 100);
  const made = eq - rules.initial;
  const goal = target - rules.initial;

  const eaDayStopAt = ref - rules.eaDailyStop;
  const eaLockAt = ref + rules.eaProfitLock;

  const minDay = (rules.profitDayPct / 100) * rules.initial;
  const profitDays = (all?.days ?? []).filter((d) => d.trades > 0 && d.net >= minDay).length;
  const tradedDays = (all?.days ?? []).filter((d) => d.trades > 0).map((d) => d.day);
  const lastTraded = tradedDays.length ? Math.max(...tradedDays) : null;
  const daysSince = (() => {
    if (!lastTraded) return null;
    const k = String(lastTraded);
    const t = Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
    return Math.floor((s.serverTime * 1000 - t) / 86400000);
  })();

  const status =
    eq <= maxFloor
      ? { t: "Max loss breached", c: "text-down" }
      : eq <= dailyFloor
        ? { t: "Daily loss breached", c: "text-down" }
        : eq <= eaDayStopAt
          ? { t: "EA day-stop: flat until tomorrow", c: "text-warn" }
          : eq >= target && profitDays >= rules.minProfitDays
            ? { t: "Target reached 🎉", c: "text-accent" }
            : { t: "In progress", c: "text-ink" };

  return (
    <Panel className="card-glow p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-violet/20 px-2 py-0.5 text-[11px] font-bold text-violet">{rules.firm}</span>
            <span className="rounded-md bg-panel-3 px-2 py-0.5 text-[11px] font-bold text-muted">{st.name}</span>
          </div>
          <h3 className="mt-1.5 text-lg font-bold">{rules.plan} challenge</h3>
          <p className="text-xs text-muted">Live check against the firm's rules and the EA's own tighter stops</p>
        </div>
        <div className="text-right">
          <div className="text-xs text-muted">Status</div>
          <div className={`font-bold ${status.c}`}>{status.t}</div>
        </div>
      </div>

      <Journey rules={rules} made={made} />

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {/* profit target */}
        <div className="rounded-xl bg-panel-2 p-4">
          <div className="flex items-baseline justify-between text-xs text-muted">
            <span>{st.name === "Funded" ? "First payout goal" : `${st.name} target`} ({st.targetPct}%)</span>
            <span className="num">{m(target)}</span>
          </div>
          <div className={`num mt-1 text-xl font-extrabold ${made >= 0 ? "text-accent" : "text-down"}`}>
            {money(made, cur)} <span className="text-sm font-semibold text-muted">/ {m(goal)}</span>
          </div>
          <Bar pct={(made / goal) * 100} tone="bg-accent" />
          <div className="num mt-1.5 text-[11px] text-muted">{made >= goal ? "Target hit" : `${m(goal - made)} to go`}</div>
        </div>

        {/* daily loss */}
        <div className="rounded-xl bg-panel-2 p-4">
          <div className="flex items-baseline justify-between text-xs text-muted">
            <span>Daily loss room ({rules.dailyLossPct}%)</span>
            <span className="num">floor {m(dailyFloor)}</span>
          </div>
          <div className={`num mt-1 text-xl font-extrabold ${dailyRoom / dailyLimit > 0.5 ? "text-ink" : dailyRoom / dailyLimit > 0.25 ? "text-warn" : "text-down"}`}>
            {m(Math.max(0, dailyRoom))} <span className="text-sm font-semibold text-muted">left</span>
          </div>
          <Bar pct={(dailyRoom / dailyLimit) * 100} tone={roomTone((dailyRoom / dailyLimit) * 100)} />
          <div className="num mt-1.5 text-[11px] text-muted">
            Day start {m(ref)} · EA stops at {m(eaDayStopAt)}
          </div>
        </div>

        {/* max loss */}
        <div className="rounded-xl bg-panel-2 p-4">
          <div className="flex items-baseline justify-between text-xs text-muted">
            <span>Max loss room ({rules.maxLossPct}%)</span>
            <span className="num">floor {m(maxFloor)}</span>
          </div>
          <div
            className={`num mt-1 text-xl font-extrabold ${maxRoom / (rules.initial - maxFloor) > 0.5 ? "text-ink" : maxRoom / (rules.initial - maxFloor) > 0.25 ? "text-warn" : "text-down"}`}
          >
            {m(Math.max(0, maxRoom))} <span className="text-sm font-semibold text-muted">left</span>
          </div>
          <Bar pct={(maxRoom / (rules.initial - maxFloor)) * 100} tone={roomTone((maxRoom / (rules.initial - maxFloor)) * 100)} />
          <div className="num mt-1.5 text-[11px] text-muted">EA stops for good at {m(rules.eaFloor)}</div>
        </div>
      </div>

      <div className="num mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-xl bg-panel-2 px-3 py-2.5">
          <div className="text-[11px] text-muted">Profitable days</div>
          <div className="font-bold">
            {profitDays} / {rules.minProfitDays} <span className="text-[11px] font-normal text-muted">(≥ {m(minDay)})</span>
          </div>
        </div>
        <div className="rounded-xl bg-panel-2 px-3 py-2.5">
          <div className="text-[11px] text-muted">Equity / balance</div>
          <div className="font-bold">
            {m(eq)} <span className="text-[11px] font-normal text-muted">/ {m(bal)}</span>
          </div>
        </div>
        <div className="rounded-xl bg-panel-2 px-3 py-2.5">
          <div className="text-[11px] text-muted">EA profit lock today</div>
          <div className="font-bold">{rules.eaProfitLock > 0 ? m(eaLockAt) : "Off · no cap"}</div>
        </div>
        <div className="rounded-xl bg-panel-2 px-3 py-2.5">
          <div className="text-[11px] text-muted">Inactivity</div>
          <div className="font-bold">{daysSince === null ? `No trades yet · ${rules.inactivityDays}-day limit` : `${daysSince} / ${rules.inactivityDays} days`}</div>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-dim">
        Day start uses the balance at the start of the broker server day; the firm uses the higher of balance or equity then, so its
        limit can be a little tighter. Numbers {fmt(rules.dailyLossPct, 0)}% / {fmt(rules.maxLossPct, 0)}% from the firm's account page.
      </p>
    </Panel>
  );
}
