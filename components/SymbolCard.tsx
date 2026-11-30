"use client";
import { useEffect, useState } from "react";
import type { CommandRequest, CommandResponse, SettingKey, SymbolState } from "@/lib/types";
import { fmt, money, pnlClass } from "@/lib/client";
import { ConfirmButton, ConfirmDialog, Panel, Pill } from "./ui";
import { PairIcon, pairName } from "./PairIcon";

type Send = (c: CommandRequest) => Promise<CommandResponse>;

const SETTINGS: { key: SettingKey; label: string; hint: string; price?: boolean; int?: boolean; bool?: boolean }[] = [
  { key: "INIT_LOT", label: "First lot (SEED)", hint: "First trade of a basket" },
  { key: "FAV_LOT", label: "Pyramid lot", hint: "Lot of each add in profit direction" },
  { key: "FAV_STEP", label: "Favour distance", hint: "Price distance for the next pyramid", price: true },
  { key: "TRAIL_GAP", label: "Trailing gap", hint: "How far the SL trails price", price: true },
  { key: "FIRST_ADV", label: "First recovery distance", hint: "From SEED/anchor to the first opposite lot", price: true },
  { key: "ADV_STEP", label: "Next recovery distance", hint: "Each following opposite lot", price: true },
  { key: "MULT", label: "Recovery multiplier", hint: "Previous lot × this" },
  { key: "MAX_REC", label: "Max recoveries (incl. SEED)", hint: "No more recovery lots after this", int: true },
  { key: "MAX_REC_LOT", label: "Max single recovery lot", hint: "Cap per order" },
  { key: "MAX_TOTAL_LOTS", label: "Max total lots", hint: "Hard cap for this pair" },
  { key: "MIN_NET", label: "Basket min profit ($)", hint: "Minimum net at TP (+0.25 cushion)" },
  { key: "DD_ON", label: "DD Guard", hint: "Close everything on account DD", bool: true },
  { key: "DD_PCT", label: "DD hard stop %", hint: "DD % that triggers the stop" },
];

const MODES = [
  { v: 0, label: "RUN", desc: "Runs normally" },
  { v: 1, label: "FINISH", desc: "Finishes the current basket, no new SEED" },
  { v: 2, label: "HALT", desc: "No new orders (TP/trailing keep working)" },
];

function SettingRow({
  s,
  sym,
  send,
  digits,
}: {
  s: (typeof SETTINGS)[number];
  sym: SymbolState;
  send: Send;
  digits: number;
}) {
  const cur = sym.settings?.[s.key];
  const d = s.bool || s.int ? 0 : s.price ? Math.max(digits, 2) : 2;
  const [val, setVal] = useState<string>(cur ? cur.value.toFixed(d) : "");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!dirty && cur) setVal(cur.value.toFixed(d));
  }, [cur?.value, dirty, d, cur]);

  async function save() {
    setBusy(true);
    const r = await send({ action: "set", symbol: sym.symbol, key: s.key, value: val });
    setBusy(false);
    if (r.ok) setDirty(false);
  }
  async function reset() {
    setBusy(true);
    await send({ action: "reset", symbol: sym.symbol, key: s.key });
    setBusy(false);
    setDirty(false);
  }

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-line/60 py-1.5">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-sm">
          {s.label}
          {cur?.override && <Pill tone="accent">website</Pill>}
        </div>
        <div className="truncate text-[11px] text-muted">{s.hint}</div>
      </div>
      <div className="flex items-center gap-1.5">
        {s.bool ? (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await send({ action: "set", symbol: sym.symbol, key: s.key, value: cur?.value ? "0" : "1" });
              setBusy(false);
            }}
            className={`w-20 rounded-md border px-2 py-1 text-xs font-semibold ${
              cur?.value ? "border-up/50 bg-up/10 text-up" : "border-line text-muted"
            }`}
          >
            {cur?.value ? "ON" : "OFF"}
          </button>
        ) : (
          <input
            type="number"
            step="any"
            value={val}
            onChange={(e) => {
              setVal(e.target.value);
              setDirty(true);
            }}
            onKeyDown={(e) => e.key === "Enter" && dirty && save()}
            className={`num w-28 rounded-md border bg-panel-2 px-2 py-1 text-right text-sm outline-none focus:border-accent ${
              dirty ? "border-warn" : "border-line"
            }`}
          />
        )}
        {!s.bool && (
          <button
            type="button"
            onClick={save}
            disabled={!dirty || busy}
            className="rounded-md border border-accent/50 px-2 py-1 text-xs font-semibold text-accent hover:bg-accent/10 disabled:opacity-30"
          >
            Save
          </button>
        )}
        <button
          type="button"
          title="Back to the EA input value"
          onClick={reset}
          disabled={!cur?.override || busy}
          className="rounded-md border border-line px-2 py-1 text-xs text-muted hover:text-white disabled:opacity-30"
        >
          ↺
        </button>
      </div>
    </div>
  );
}

export default function SymbolCard({ sym, send, currency, manualOnly = false }: { sym: SymbolState; send: Send; currency: string; manualOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const d = sym.digits;
  const flat = sym.dir < 0;
  const dirLabel = flat ? "FLAT" : sym.dir === 0 ? "BUY basket" : "SELL basket";
  const sigLabel = sym.sig === 1 ? "BUY" : sym.sig === -1 ? "SELL" : "WAIT";
  const mid = (sym.bid + sym.ask) / 2;
  const recDist = sym.nextRec > 0 ? Math.abs(sym.nextRec - (sym.dir === 0 ? sym.ask : sym.bid)) : 0;
  const pyrDist = sym.nextPyr > 0 ? Math.abs(sym.nextPyr - (sym.dir === 0 ? sym.bid : sym.ask)) : 0;
  const modePending = sym.modeWanted !== sym.mode;
  const [askDir, setAskDir] = useState<0 | 1 | 2>(0);
  const [askLock, setAskLock] = useState<0 | 1 | 2>(0);
  const lock = sym.lock ?? 0;
  const md = sym.manualDir ?? 0;
  const mdSide = md % 10; // 1 BUY, 2 SELL
  const mdRunning = md >= 11;

  return (
    <Panel className="card-glow p-5">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PairIcon symbol={sym.symbol} size={40} />
          <div className="mr-1">
            <h2 className="text-lg font-bold leading-tight tracking-tight">{sym.symbol}</h2>
            <div className="text-xs text-muted">{pairName(sym.symbol)}</div>
          </div>
          {sym.online ? <Pill tone="up">EA live</Pill> : <Pill tone="down">EA offline</Pill>}
          {!manualOnly && <Pill tone={sym.sig === 1 ? "up" : sym.sig === -1 ? "down" : "neutral"}>Signal {sigLabel}</Pill>}
          {sym.locked && <Pill tone="accent">🔒 locked</Pill>}
          {!sym.safe && <Pill tone="down">SAFETY STOP: distance smaller than spread</Pill>}
          {sym.mixed && <Pill tone="warn">Mixed BUY/SELL</Pill>}
          {sym.dayStop && <Pill tone="warn">Day stop</Pill>}
        </div>
        <div className="num text-sm text-muted">
          <span className="text-down">{fmt(sym.bid, d)}</span> / <span className="text-up">{fmt(sym.ask, d)}</span>
          <span className="ml-2 text-xs">spread {fmt((sym.ask - sym.bid) * Math.pow(10, d), 0)} pts</span>
        </div>
      </div>

      {/* mode */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-lg border border-line">
          {MODES.map((m) => {
            const active = sym.modeWanted === m.v;
            const tone = m.v === 0 ? "bg-up text-black" : m.v === 1 ? "bg-warn text-black" : "bg-down text-white";
            return (
              <button
                key={m.v}
                type="button"
                title={m.desc}
                onClick={() => {
                  if (active) return;
                  if (m.v === 0 && !window.confirm(`Set ${sym.symbol} to RUN? The EA will start opening new trades.`)) return;
                  send({ action: "mode", symbol: sym.symbol, value: String(m.v) });
                }}
                className={`px-3 py-1.5 text-xs font-bold ${active ? tone : "text-muted hover:bg-panel-2"}`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-muted">{MODES[sym.modeWanted]?.desc}</span>
        {modePending && <Pill tone="warn">Applying on EA…</Pill>}
      </div>
      {sym.mode === 2 && (
        <div className="mt-2 rounded-md border border-down/40 bg-down/10 px-3 py-1.5 text-xs text-down">
          HALT: this EA will not open new trades. Press RUN to start it.
        </div>
      )}

      {/* side lock: every basket in one side until changed */}
      {sym.lock !== undefined && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-muted">Side lock</span>
          <div className="inline-flex overflow-hidden rounded-lg border border-line">
            {([
              { v: 0, label: "AUTO", tone: "bg-accent text-black" },
              { v: 1, label: "ONLY BUY", tone: "bg-up text-black" },
              { v: 2, label: "ONLY SELL", tone: "bg-down text-white" },
            ] as const).map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => {
                  if (lock === o.v) return;
                  if (o.v === 0) send({ action: "lock", symbol: sym.symbol, value: "0" });
                  else setAskLock(o.v);
                }}
                className={`px-3 py-1.5 text-xs font-bold ${lock === o.v ? o.tone : "text-muted hover:bg-panel-2"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted">
            {lock === 0 ? "AUTO: signal picks BUY or SELL for every new basket" : `Every new basket opens ${lock === 1 ? "BUY" : "SELL"}, whatever the signal, until you change it`}
          </span>
        </div>
      )}
      <ConfirmDialog
        open={askLock !== 0}
        title={`${sym.symbol}: lock every basket to ${askLock === 1 ? "BUY" : "SELL"}?`}
        confirmLabel={`Yes, only ${askLock === 1 ? "BUY" : "SELL"}`}
        onCancel={() => setAskLock(0)}
        onConfirm={async () => {
          const v = askLock;
          setAskLock(0);
          await send({ action: "lock", symbol: sym.symbol, value: String(v) });
        }}
      >
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            Every new basket opens <b className="text-white">{askLock === 1 ? "BUY" : "SELL"}</b>, even when the signal says the other side. It stays like this after TP until you press AUTO.
          </li>
          {flat && sym.mode === 0 && <li>{sym.symbol} is flat and in RUN, so a {askLock === 1 ? "BUY" : "SELL"} SEED opens right away (REAL account).</li>}
          {!flat && <li>The basket that is open now is not flipped; the lock starts with the next basket.</li>}
        </ul>
      </ConfirmDialog>

      {/* next basket direction (manual, one basket) */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-muted">{manualOnly ? "Direction" : "Next basket"}</span>
        <div className="inline-flex overflow-hidden rounded-lg border border-line">
          {([
            { v: 0, label: manualOnly ? "NONE" : "AUTO", tone: manualOnly ? "bg-panel-3 text-ink" : "bg-accent text-black" }, // AUTO = smart multi-timeframe analysis
            { v: 1, label: "BUY", tone: "bg-up text-black" },
            { v: 2, label: "SELL", tone: "bg-down text-white" },
          ] as const).filter((o) => !(manualOnly && o.v === 0)).map((o) => {
            const active = o.v === 0 ? md === 0 : mdSide === o.v && !mdRunning;
            return (
              <button
                key={o.v}
                type="button"
                onClick={() => {
                  if (active) return;
                  if (o.v === 0) send({ action: "dir", symbol: sym.symbol, value: "0" });
                  else setAskDir(o.v);
                }}
                className={`px-3 py-1.5 text-xs font-bold ${active ? o.tone : "text-muted hover:bg-panel-2"}`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-muted">
          {md === 0 && (manualOnly ? "Manual only: nothing opens until you press BUY or SELL" : "Smart AUTO: EA reads H4 + H1 + M15 and picks the side for every new basket")}
          {(md === 1 || md === 2) &&
            (sym.mode === 2
              ? `${mdSide === 1 ? "BUY" : "SELL"} is set, but nothing opens while in HALT`
              : flat
              ? `${mdSide === 1 ? "BUY" : "SELL"} basket opens immediately`
              : `${mdSide === 1 ? "BUY" : "SELL"} basket after the current basket TP (all positions) is hit, then ${manualOnly ? "the EA waits for you" : "AUTO"}`)}
        </span>
      </div>
      {mdRunning && (
        <div className="mt-2 rounded-md border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs text-accent">
          Manual {mdSide === 1 ? "BUY" : "SELL"} basket is running. When its TP is hit the EA{" "}
          {manualOnly ? "stops and waits for your next BUY/SELL." : "goes back to AUTO analysis."}
        </div>
      )}
      <ConfirmDialog
        open={askDir !== 0}
        title={`${sym.symbol}: make the next basket ${askDir === 1 ? "BUY" : "SELL"}?`}
        confirmLabel={`Yes, next basket ${askDir === 1 ? "BUY" : "SELL"}`}
        onCancel={() => setAskDir(0)}
        onConfirm={async () => {
          const v = askDir;
          setAskDir(0);
          await send({ action: "dir", symbol: sym.symbol, value: String(v) });
        }}
      >
        <ul className="list-disc space-y-1 pl-5 text-muted">
          {flat ? (
            sym.mode === 2 ? (
              <li>
                {sym.symbol} is in <b className="text-white">HALT</b>. Nothing opens until you set it to RUN or
                FINISH.
              </li>
            ) : (
              <li>
                {sym.symbol} has no open position, so a{" "}
                <b className="text-white">{askDir === 1 ? "BUY" : "SELL"} SEED opens immediately</b> ({manualOnly ? "prop account" : "REAL account"}).
              </li>
            )
          ) : (
            <li>
              The current {sym.dir === 0 ? "BUY" : "SELL"} basket TP now applies to <b className="text-white">all positions</b>{" "}
              (PYR too), so {sym.symbol} closes fully at TP. After that a{" "}
              <b className="text-white">{askDir === 1 ? "BUY" : "SELL"}</b> basket opens.
            </li>
          )}
          <li>Whatever the signal, this one basket runs in your direction (with recovery and pyramiding).</li>
          <li>
            {manualOnly ? (
              <>
                When that basket hits TP the EA <b className="text-white">stops and waits</b> for your next BUY/SELL. Trailing
                keeps running while it is in profit, and the $220 day stop closes everything if hit.
              </>
            ) : (
              <>
                When that basket hits TP the EA goes <b className="text-white">back to AUTO</b> (its own analysis) and the
                mode stays RUN.
              </>
            )}
          </li>
          {sym.mode === 1 && <li>FINISH mode is overridden for this direction.</li>}
        </ul>
      </ConfirmDialog>

      {/* basket */}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted">Basket</div>
          <div className={`text-sm font-semibold ${flat ? "text-muted" : sym.dir === 0 ? "text-up" : "text-down"}`}>{dirLabel}</div>
          <div className="num text-xs text-muted">
            {sym.pos} pos · {fmt(sym.lots, 2)} lot
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted">Floating</div>
          <div className={`num text-sm font-semibold ${pnlClass(sym.floating)}`}>{money(sym.floating, currency)}</div>
          <div className="num text-xs text-muted">
            REC {sym.nrec} · PYR {sym.npyr}
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted">Basket TP</div>
          <div className="num text-sm font-semibold">{sym.tp > 0 ? fmt(sym.tp, d) : "—"}</div>
          <div className="num text-xs text-muted">BE {sym.be > 0 ? fmt(sym.be, d) : "—"}</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted">Next levels</div>
          <div className="num text-xs">
            <span className="text-down">REC</span> {sym.nextRec > 0 ? `${fmt(sym.nextRec, d)} (${fmt(recDist, d)})` : "—"}
          </div>
          {sym.nextRec > 0 && (
            <div className="num text-[10px] text-muted">
              {/* EA: first recovery of a basket (no REC yet) uses FIRST_ADV, later ones ADV_STEP */}
              gap {sym.nrec === 0
                ? `${fmt(sym.settings.FIRST_ADV?.value, d)} (first recovery)`
                : `${fmt(sym.settings.ADV_STEP?.value, d)} (next recovery)`}
            </div>
          )}
          <div className="num text-xs">
            <span className="text-up">PYR</span> {sym.nextPyr > 0 ? `${fmt(sym.nextPyr, d)} (${fmt(pyrDist, d)})` : "—"}
          </div>
        </div>
      </div>

      {/* actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-white"
        >
          {open ? "Hide settings ▲" : "Settings ▼"}
        </button>
        <ConfirmButton
          disabled={sym.pos === 0}
          onConfirm={async () => {
            await send({ action: "close_symbol", symbol: sym.symbol });
          }}
          confirmText={`${sym.symbol}: close all + HALT?`}
        >
          {sym.symbol} basket close
        </ConfirmButton>
      </div>

      {open && (
        <div className="mt-3">
          {SETTINGS.map((s) => (
            <SettingRow key={s.key} s={s} sym={sym} send={send} digits={d} />
          ))}
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => send({ action: "reset", symbol: sym.symbol, key: "ALL" })}
              className="rounded-md border border-line px-2.5 py-1 text-xs text-muted hover:text-white"
            >
              Reset all to EA inputs
            </button>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Website settings override the EA inputs and apply on the next tick. Price distances are in {sym.symbol}{" "}
            price units (mid {fmt(mid, d)}).
          </p>
        </div>
      )}
    </Panel>
  );
}
