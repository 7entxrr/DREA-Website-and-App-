import { NextResponse } from "next/server";
import { readState } from "@/lib/bridge";
import { isTrustedRequest } from "@/lib/guard";
import type { StateResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isTrustedRequest(req)) return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  try {
    const { state, ageSec, dir } = await readState();
    const body: StateResponse = { ok: true, state, ageSec, stale: ageSec > 5, dir };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const body: StateResponse = { ok: false, error: (e as Error).message };
    return NextResponse.json(body, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
}
