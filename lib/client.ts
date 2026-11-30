"use client";
import type { CommandRequest, CommandResponse, HistoryResponse, StateResponse } from "./types";

const HEADERS = { "x-drea": "1" };

export async function fetchState(): Promise<StateResponse> {
  const r = await fetch("/api/state", { headers: HEADERS, cache: "no-store" });
  if (r.status === 403) return { ok: false, error: "Forbidden: open the dashboard from its own address" };
  return r.json();
}

export async function postCommand(c: CommandRequest): Promise<CommandResponse> {
  try {
    const r = await fetch("/api/command", {
      method: "POST",
      headers: { ...HEADERS, "Content-Type": "application/json" },
      body: JSON.stringify(c),
    });
    return await r.json();
  } catch (e) {
    return { ok: false, msg: (e as Error).message };
  }
}

export function fmt(v: number | undefined, d = 2): string {
  if (v === undefined || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function money(v: number | undefined, cur = "USD"): string {
  if (v === undefined || !Number.isFinite(v)) return "—";
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  const sym = cur === "USD" ? "$" : cur + " ";
  return `${sign}${sym}${fmt(Math.abs(v), 2)}`;
}

export function pnlClass(v: number): string {
  return v > 0 ? "text-up" : v < 0 ? "text-down" : "text-muted";
}

// MT5 times (deals, positions, server clock) are broker server time. Everything on the website is
// shown in IST: broker offset is measured from the live serverTime, so summer/winter changes follow.
let serverOffset = 7200; // seconds the broker clock is ahead of UTC (GMT+2 in winter)
const IST = 19800; // UTC+5:30
export function setServerClock(serverTime: number) {
  serverOffset = Math.round((serverTime - Date.now() / 1000) / 1800) * 1800;
}
/** broker server epoch -> epoch whose UTC fields read as IST wall-clock time */
export const toIst = (serverEpoch: number) => serverEpoch - serverOffset + IST;

/** HH:MM:SS in IST */
export function timeServer(epochSec: number): string {
  return new Date(toIst(epochSec) * 1000).toISOString().slice(11, 19);
}

export async function fetchHistory(from: string, to: string, lite = false): Promise<HistoryResponse> {
  try {
    const r = await fetch(`/api/history?from=${from}&to=${to}${lite ? "&lite=1" : ""}`, { headers: HEADERS, cache: "no-store" });
    return await r.json();
  } catch (e) {
    return { ok: false, msg: (e as Error).message };
  }
}
