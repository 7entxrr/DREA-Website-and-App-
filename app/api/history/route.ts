import { NextResponse } from "next/server";
import { sendCommand } from "@/lib/bridge";
import { isTrustedRequest } from "@/lib/guard";
import type { HistoryData, HistoryResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

const DAY_RE = /^\d{8}$/;

/** GET /api/history?from=yyyymmdd&to=yyyymmdd[&lite=1]  (broker server days, inclusive). Read-only.
 *  lite=1 drops the deal list (summary, days and per-pair totals only). */
export async function GET(req: Request) {
  if (!isTrustedRequest(req)) return NextResponse.json({ ok: false, msg: "forbidden" }, { status: 403 });
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!DAY_RE.test(from) || !DAY_RE.test(to) || to < from) {
    return NextResponse.json({ ok: false, msg: "invalid dates" } satisfies HistoryResponse, { status: 400 });
  }
  const res = await sendCommand({ action: "history", key: from, value: to }, 20000);
  const lite = url.searchParams.get("lite") === "1";
  const body: HistoryResponse = res.ok
    ? { ok: true, data: lite ? { ...(res.data as HistoryData), deals: [] } : (res.data as HistoryData) }
    : { ok: false, msg: res.msg };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
