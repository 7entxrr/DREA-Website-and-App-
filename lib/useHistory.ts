"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { HistoryData } from "./types";
import { fetchHistory, toIst } from "./client";

export type RangeId = "today" | "yesterday" | "7d" | "30d" | "custom";

export const RANGES: { id: RangeId; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "custom", label: "Custom" },
];

/** broker server time (epoch sec) -> "YYYY-MM-DD" of that server day, shifted by n days */
export function serverDay(serverEpoch: number, offsetDays = 0): string {
  return new Date((serverEpoch + offsetDays * 86400) * 1000).toISOString().slice(0, 10);
}
export const toKey = (iso: string) => iso.replaceAll("-", "");
export function keyLabel(k: number | string): string {
  const s = String(k);
  return `${s.slice(6, 8)}-${s.slice(4, 6)}-${s.slice(0, 4)}`;
}
/** "DD-MM HH:MM:SS" in IST */
export function dateTimeServer(epoch: number): string {
  const iso = new Date(toIst(epoch) * 1000).toISOString();
  return `${iso.slice(8, 10)}-${iso.slice(5, 7)} ${iso.slice(11, 19)}`;
}

export interface RangeState {
  range: RangeId;
  setRange: (r: RangeId) => void;
  cFrom: string;
  cTo: string;
  setCFrom: (v: string) => void;
  setCTo: (v: string) => void;
  today: string;
  fromK: string;
  toK: string;
  multiDay: boolean;
}

export function useRange(serverTime: number): RangeState {
  const today = serverDay(serverTime);
  const [range, setRange] = useState<RangeId>("today");
  const [cFrom, setCFrom] = useState(() => serverDay(serverTime, -6));
  const [cTo, setCTo] = useState(today);
  let from = today;
  let to = today;
  if (range === "yesterday") from = to = serverDay(serverTime, -1);
  else if (range === "7d") from = serverDay(serverTime, -6);
  else if (range === "30d") from = serverDay(serverTime, -29);
  else if (range === "custom") {
    from = cFrom <= cTo ? cFrom : cTo;
    to = cFrom <= cTo ? cTo : cFrom;
  }
  const fromK = toKey(from);
  const toK = toKey(to);
  return { range, setRange, cFrom, cTo, setCFrom, setCTo, today, fromK, toK, multiDay: fromK !== toK };
}

/** Loads closed-trade history for [fromK, toK]; ranges that include today refresh every 10 s. */
export function useHistory(fromK: string, toK: string, todayK: string, enabled = true) {
  const [data, setData] = useState<HistoryData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const reqNo = useRef(0);

  const load = useCallback(async () => {
    const n = ++reqNo.current;
    setLoading(true);
    const r = await fetchHistory(fromK, toK);
    if (n !== reqNo.current) return;
    setLoading(false);
    if (r.ok && r.data) {
      setData(r.data);
      setErr(null);
    } else setErr(r.msg ?? "Could not load history");
  }, [fromK, toK]);

  useEffect(() => {
    if (!enabled) return;
    setData(null);
    load();
    if (toK < todayK) return;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load, toK, todayK, enabled]);

  return { data, err, loading };
}

/** Summary of the last 400 days (days, per-pair totals, win/loss counts; no deal list). Refreshes every minute. */
/** per-account first day the website counts (yyyymmdd). Older trades on that login are ignored in
 *  all-time / this-month / level / "profit could buy" stats. The broker history itself is untouched. */
export const ACCOUNT_STATS_START: Record<number, string> = {
  4040696: "20261126", // fresh $500 start on the VPS
  33818022: "20261127", // Startrader USC bot (copied by 33814735 + 33815449)
};

export function useAllTime(serverTime: number, enabled = true, login?: number) {
  const [data, setData] = useState<HistoryData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const todayK = toKey(serverDay(serverTime));
  const start = login ? ACCOUNT_STATS_START[login] : undefined;
  const fromK = start && start <= todayK ? start : toKey(serverDay(serverTime, -399));
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = async () => {
      const r = await fetchHistory(fromK, todayK, true);
      if (!alive) return;
      if (r.ok && r.data) {
        setData(r.data);
        setErr(null);
      } else setErr(r.msg ?? "Could not load history");
    };
    load();
    const t = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [fromK, todayK, enabled]);
  return { data, err };
}
