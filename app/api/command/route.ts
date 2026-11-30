import { NextResponse } from "next/server";
import { sendCommand, setLock, validateCommand } from "@/lib/bridge";
import { isTrustedRequest } from "@/lib/guard";
import type { CommandRequest } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isTrustedRequest(req)) return NextResponse.json({ ok: false, msg: "forbidden" }, { status: 403 });
  let body: CommandRequest;
  try {
    body = (await req.json()) as CommandRequest;
  } catch {
    return NextResponse.json({ ok: false, msg: "bad json" }, { status: 400 });
  }
  const err = validateCommand(body);
  if (err) return NextResponse.json({ ok: false, msg: err }, { status: 400 });
  const res =
    body.action === "lock"
      ? await setLock(String(body.symbol).trim(), Number(body.value))
      : await sendCommand(body);
  return NextResponse.json(res);
}
