"use client";
import type { HistoryData } from "@/lib/types";
import { fmt, money, pnlClass, timeServer } from "@/lib/client";
import { dateTimeServer, keyLabel } from "@/lib/useHistory";
import { PairIcon } from "./PairIcon";
import { Panel } from "./ui";

const ddClass = (v: number) => (v >= 20 ? "text-down" : v >= 10 ? "text-warn" : "text-ink");
const bal = (v: number | undefined, cur: string) => (v === undefined ? "—" : money(v, cur).replace("+", ""));

/** Day-by-day table + every closed trade for the chosen range. */
export default function History({
  data,
  err,
  multiDay,
  digits,
  currency,
}: {
  data: HistoryData | null;
  err: string | null;
  multiDay: boolean;
  digits: Record<string, number>;
  currency: string;
}) {
  if (err) return <Panel className="p-5 text-sm text-down">{err}</Panel>;
  if (!data) return <Panel className="p-10 text-center text-sm text-muted">Loading history…</Panel>;

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4">
        <Panel className="card-glow col-span-2 p-5 md:col-span-1">
          <div className="text-sm text-muted">Realized</div>
          <div className={`num mt-1 text-2xl font-bold ${data.realized >= 0 ? "text-accent" : "text-down"}`}>{money(data.realized, currency)}</div>
          <div className="mt-1 text-xs text-muted">{data.trades} closed trades</div>
        </Panel>
        <Panel className="p-5">
          <div className="text-sm text-muted">{multiDay ? "Balance (end)" : "Balance (end of day)"}</div>
          <div className="num mt-1 text-2xl font-bold">{bal(data.endBalance, currency)}</div>
          <div className="num mt-1 text-xs text-muted">
            Start {bal(data.startBalance, currency)}
            {data.deposits ? ` · Deposit/withdraw ${money(data.deposits, currency)}` : ""}
          </div>
        </Panel>
        <Panel className="card-glow-violet p-5">
          <div className="text-sm text-muted">Max DD</div>
          <div className={`num mt-1 text-2xl font-bold ${data.maxDDPct === null ? "" : ddClass(data.maxDDPct)}`}>
            {data.maxDDPct === null ? "—" : `${fmt(data.maxDDPct, 2)}%`}
          </div>
          <div className="num mt-1 text-xs text-muted">
            {data.maxDDPct === null
              ? "No drawdown record for this period"
              : `${money(-(data.maxDDUsd ?? 0), currency)}${data.maxDDTime ? ` · ${dateTimeServer(data.maxDDTime)}` : ""}`}
          </div>
        </Panel>
      </div>
      {multiDay && data.days.length > 0 && (
        <Panel className="overflow-hidden">
          <div className="border-b border-line px-5 py-3">
            <h3 className="font-semibold">By day</h3>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-panel text-[11px] uppercase tracking-wider text-muted">
                <tr className="text-left">
                  <th className="px-5 py-2.5 font-medium">Day</th>
                  <th className="px-3 py-2.5 text-right font-medium">Realized</th>
                  <th className="px-3 py-2.5 text-right font-medium">Balance (end of day)</th>
                  <th className="px-5 py-2.5 text-right font-medium">Max DD</th>
                </tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr key={d.day} className="border-t border-line/60 hover:bg-white/[.02]">
                    <td className="num px-5 py-2.5">{keyLabel(d.day)}</td>
                    <td className={`num px-3 py-2.5 text-right font-semibold ${pnlClass(d.net)}`}>{money(d.net, currency)}</td>
                    <td className="num px-3 py-2.5 text-right">
                      {bal(d.balance, currency)}
                      {d.flow ? <span className="block text-[11px] text-muted">Deposit/withdraw {money(d.flow, currency)}</span> : null}
                    </td>
                    <td className={`num px-5 py-2.5 text-right ${d.maxDDPct === null ? "text-muted" : ddClass(d.maxDDPct)}`}>
                      {d.maxDDPct === null ? "—" : `${fmt(d.maxDDPct, 2)}% (${money(-(d.maxDDUsd ?? 0), currency)})`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h3 className="font-semibold">Closed trades</h3>
          <span className="text-xs text-muted">{data.deals.length} trades · IST</span>
        </div>
        <ul className="lg:hidden">
          {data.deals.length === 0 && <li className="px-5 py-10 text-center text-sm text-muted">No closed trades in this period</li>}
          {data.deals.slice(0, 300).map((d) => (
            <li key={d.deal} className="flex items-center gap-3 border-t border-line/60 px-4 py-3 first:border-t-0">
              <PairIcon symbol={d.symbol} size={38} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{d.symbol}</div>
                <div className="truncate text-xs text-muted">
                  {d.side.toUpperCase()} · {fmt(d.volume, 2)} lot · {multiDay ? dateTimeServer(d.time).slice(0, 11) : timeServer(d.time)}
                </div>
              </div>
              <div className={`num font-bold ${d.net >= 0 ? "text-accent" : "text-down"}`}>{money(d.net, currency)}</div>
            </li>
          ))}
          {data.deals.length > 300 && <li className="px-4 py-3 text-center text-xs text-muted">Showing the latest 300 (all on desktop)</li>}
        </ul>
        <div className="hidden max-h-[560px] overflow-auto lg:block">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-panel text-[11px] uppercase tracking-wider text-muted">
              <tr className="text-left">
                <th className="px-5 py-2.5 font-medium">Time</th>
                <th className="px-3 py-2.5 font-medium">Pair</th>
                <th className="px-3 py-2.5 font-medium">Side</th>
                <th className="px-3 py-2.5 text-right font-medium">Lot</th>
                <th className="px-3 py-2.5 text-right font-medium">Close price</th>
                <th className="px-3 py-2.5 text-right font-medium">Net</th>
                <th className="px-5 py-2.5 font-medium">Comment</th>
              </tr>
            </thead>
            <tbody>
              {data.deals.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-muted">
                    No closed trades in this period
                  </td>
                </tr>
              )}
              {data.deals.map((d) => (
                <tr key={d.deal} className="border-t border-line/60 hover:bg-white/[.02]">
                  <td className="num px-5 py-2 text-muted">{multiDay ? dateTimeServer(d.time) : timeServer(d.time)}</td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <PairIcon symbol={d.symbol} size={22} />
                      {d.symbol}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        d.side === "buy" ? "bg-up/10 text-up" : "bg-down/10 text-down"
                      }`}
                    >
                      {d.side.toUpperCase()}
                    </span>
                  </td>
                  <td className="num px-3 py-2 text-right">{fmt(d.volume, 2)}</td>
                  <td className="num px-3 py-2 text-right">
                    {fmt(d.price, digits[d.symbol] ?? (d.symbol.includes("JPY") ? 3 : 2))}
                  </td>
                  <td className={`num px-3 py-2 text-right font-semibold ${pnlClass(d.net)}`}>{money(d.net, currency)}</td>
                  <td className="px-5 py-2 text-xs text-muted">{d.comment}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.capped && <div className="px-5 py-2 text-xs text-muted">Showing only the latest {data.deals.length} trades.</div>}
        </div>
      </Panel>
    </div>
  );
}
