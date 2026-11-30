"use client";
import type { ClosedDeal, CommandRequest, CommandResponse, Position } from "@/lib/types";
import { fmt, money, pnlClass, timeServer } from "@/lib/client";
import { ConfirmButton, Panel } from "./ui";
import { PairIcon } from "./PairIcon";

function digitsOf(p: { symbol: string }, map: Record<string, number>) {
  return map[p.symbol] ?? (p.symbol.includes("JPY") ? 3 : 2);
}

export function PositionsTable({
  positions,
  digits,
  currency,
  send,
}: {
  positions: Position[];
  digits: Record<string, number>;
  currency: string;
  send: (c: CommandRequest) => Promise<CommandResponse>;
}) {
  const rows = [...positions].sort((a, b) => a.symbol.localeCompare(b.symbol) || a.time - b.time);
  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h3 className="text-sm font-semibold">Open positions ({rows.length})</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-[11px] uppercase tracking-wider text-muted">
            <tr className="text-left">
              <th className="px-4 py-2">Ticket</th>
              <th className="px-2 py-2">Symbol</th>
              <th className="px-2 py-2">Type</th>
              <th className="px-2 py-2 text-right">Lot</th>
              <th className="px-2 py-2 text-right">Open</th>
              <th className="px-2 py-2 text-right">Price</th>
              <th className="px-2 py-2 text-right">SL</th>
              <th className="px-2 py-2 text-right">TP</th>
              <th className="px-2 py-2 text-right">P/L</th>
              <th className="px-2 py-2">Tag</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={11} className="px-4 py-6 text-center text-muted">
                  No open positions
                </td>
              </tr>
            )}
            {rows.map((p) => {
              const d = digitsOf(p, digits);
              const net = p.profit + p.swap;
              return (
                <tr key={p.ticket} className="border-t border-line/60 hover:bg-panel-2/60">
                  <td className="num px-4 py-1.5 text-muted">{p.ticket}</td>
                  <td className="px-2 py-1.5 font-medium">
                    <span className="flex items-center gap-2">
                      <PairIcon symbol={p.symbol} size={22} />
                      {p.symbol}
                    </span>
                  </td>
                  <td className={`px-2 py-1.5 font-semibold ${p.type === "buy" ? "text-up" : "text-down"}`}>
                    {p.type.toUpperCase()}
                  </td>
                  <td className="num px-2 py-1.5 text-right">{fmt(p.volume, 2)}</td>
                  <td className="num px-2 py-1.5 text-right">{fmt(p.open, d)}</td>
                  <td className="num px-2 py-1.5 text-right">{fmt(p.current, d)}</td>
                  <td className="num px-2 py-1.5 text-right text-muted">{p.sl > 0 ? fmt(p.sl, d) : "—"}</td>
                  <td className="num px-2 py-1.5 text-right text-muted">{p.tp > 0 ? fmt(p.tp, d) : "—"}</td>
                  <td className={`num px-2 py-1.5 text-right font-semibold ${pnlClass(net)}`}>{money(net, currency)}</td>
                  <td className="px-2 py-1.5 text-xs text-muted">{p.comment || (p.ours ? "" : "manual")}</td>
                  <td className="px-4 py-1.5 text-right">
                    <ConfirmButton
                      onConfirm={async () => {
                        await send({ action: "close_position", ticket: p.ticket });
                      }}
                      confirmText="Close?"
                    >
                      Close
                    </ConfirmButton>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function ClosedTable({
  deals,
  digits,
  currency,
}: {
  deals: ClosedDeal[];
  digits: Record<string, number>;
  currency: string;
}) {
  return (
    <Panel className="overflow-hidden">
      <div className="border-b border-line px-4 py-2.5">
        <h3 className="text-sm font-semibold">Closed today (last {deals.length})</h3>
      </div>
      <div className="max-h-80 overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-panel text-[11px] uppercase tracking-wider text-muted">
            <tr className="text-left">
              <th className="px-4 py-2">Time (IST)</th>
              <th className="px-2 py-2">Symbol</th>
              <th className="px-2 py-2">Side</th>
              <th className="px-2 py-2 text-right">Lot</th>
              <th className="px-2 py-2 text-right">Close price</th>
              <th className="px-2 py-2 text-right">Net</th>
              <th className="px-4 py-2">Comment</th>
            </tr>
          </thead>
          <tbody>
            {deals.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-muted">
                  No trades closed today yet
                </td>
              </tr>
            )}
            {deals.map((d) => (
              <tr key={d.deal} className="border-t border-line/60">
                <td className="num px-4 py-1.5 text-muted">{timeServer(d.time)}</td>
                <td className="px-2 py-1.5">{d.symbol}</td>
                <td className={`px-2 py-1.5 font-semibold ${d.side === "buy" ? "text-up" : "text-down"}`}>{d.side.toUpperCase()}</td>
                <td className="num px-2 py-1.5 text-right">{fmt(d.volume, 2)}</td>
                <td className="num px-2 py-1.5 text-right">{fmt(d.price, digitsOf(d, digits))}</td>
                <td className={`num px-2 py-1.5 text-right font-semibold ${pnlClass(d.net)}`}>{money(d.net, currency)}</td>
                <td className="px-4 py-1.5 text-xs text-muted">{d.comment}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
