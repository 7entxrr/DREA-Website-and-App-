import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { isTrustedRequest } from "@/lib/guard";

export const dynamic = "force-dynamic";

/**
 * Phone registration + notification settings for the VPS notifier service.
 * The notifier reads devices.json; this route only writes it. Nothing here can trade.
 *
 * POST { action: "register", token, prefs? }   -> save/replace a device
 * POST { action: "prefs", token, prefs }         -> update its settings
 * POST { action: "test", token }                 -> ask the notifier to send a test push
 * GET  ?token=...                                -> that device's settings
 */

const DIR = process.env.NOTIFY_DIR || path.join(process.cwd(), ".notify");
const DEVICES = path.join(DIR, "devices.json");
const QUEUE = path.join(DIR, "queue");

interface Prefs {
  critical: boolean; // disconnects, Algo OFF, EA offline, DD, margin, safety, request limit
  tp: boolean; // basket closed at TP
  money: boolean; // deposit / withdrawal
  finish: boolean; // FINISH pair fully closed
  daily: boolean; // end-of-day report
  sl: boolean; // every position closed by SL / trailing / hand
  trail: boolean; // every trailing (PYR) or SEED lot opened
  rec: boolean; // every recovery lot opened
  ddLevels: number[]; // % drawdown alert levels
  marginLevel: number; // % margin level alert
  quietStart: string; // "HH:MM" IST, "" = off (only critical alerts during quiet hours)
  quietEnd: string;
}

const DEFAULT_PREFS: Prefs = {
  critical: true,
  tp: true,
  money: true,
  finish: true,
  daily: true,
  sl: true,
  trail: true,
  rec: true,
  ddLevels: [10, 20, 30],
  marginLevel: 300,
  quietStart: "",
  quietEnd: "",
};

type Devices = Record<string, { prefs: Prefs; updated: number; name?: string }>;

const TOKEN_RE = /^[A-Za-z0-9:_\-.]{20,400}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanPrefs(p: unknown, base: Prefs): Prefs {
  const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
  const b = (k: keyof Prefs) => (typeof o[k] === "boolean" ? (o[k] as boolean) : (base[k] as boolean));
  const levels = Array.isArray(o.ddLevels)
    ? (o.ddLevels as unknown[])
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0 && n <= 100)
        .slice(0, 6)
        .sort((a, c) => a - c)
    : base.ddLevels;
  const ml = Number(o.marginLevel);
  const qs = typeof o.quietStart === "string" && (o.quietStart === "" || HHMM.test(o.quietStart)) ? o.quietStart : base.quietStart;
  const qe = typeof o.quietEnd === "string" && (o.quietEnd === "" || HHMM.test(o.quietEnd)) ? o.quietEnd : base.quietEnd;
  return {
    critical: b("critical"),
    tp: b("tp"),
    money: b("money"),
    finish: b("finish"),
    daily: b("daily"),
    sl: b("sl"),
    trail: b("trail"),
    rec: b("rec"),
    ddLevels: levels.length ? levels : base.ddLevels,
    marginLevel: Number.isFinite(ml) && ml >= 50 && ml <= 5000 ? ml : base.marginLevel,
    quietStart: qs,
    quietEnd: qe,
  };
}

async function readDevices(): Promise<Devices> {
  try {
    return JSON.parse(await fs.readFile(DEVICES, "utf8")) as Devices;
  } catch {
    return {};
  }
}

async function writeDevices(d: Devices) {
  await fs.mkdir(DIR, { recursive: true });
  const tmp = DEVICES + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(d, null, 2), "utf8");
  await fs.rename(tmp, DEVICES);
}

export async function GET(req: Request) {
  if (!isTrustedRequest(req)) return NextResponse.json({ ok: false, msg: "forbidden" }, { status: 403 });
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!TOKEN_RE.test(token)) return NextResponse.json({ ok: false, msg: "invalid token" }, { status: 400 });
  const d = await readDevices();
  return NextResponse.json({ ok: true, registered: !!d[token], prefs: d[token]?.prefs ?? DEFAULT_PREFS });
}

export async function POST(req: Request) {
  if (!isTrustedRequest(req)) return NextResponse.json({ ok: false, msg: "forbidden" }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, msg: "bad json" }, { status: 400 });
  }
  const token = String(body.token ?? "");
  if (!TOKEN_RE.test(token)) return NextResponse.json({ ok: false, msg: "invalid token" }, { status: 400 });
  const action = String(body.action ?? "");
  const d = await readDevices();

  if (action === "register" || action === "prefs") {
    const prev = d[token]?.prefs ?? DEFAULT_PREFS;
    const prefs = body.prefs === undefined ? prev : cleanPrefs(body.prefs, prev);
    // keep at most 10 devices: drop the oldest
    const keys = Object.keys(d).filter((k) => k !== token);
    if (keys.length >= 10) {
      keys.sort((a, b) => d[a].updated - d[b].updated);
      for (const k of keys.slice(0, keys.length - 9)) delete d[k];
    }
    d[token] = { prefs, updated: Date.now(), name: typeof body.name === "string" ? body.name.slice(0, 40) : d[token]?.name };
    await writeDevices(d);
    return NextResponse.json({ ok: true, msg: action === "register" ? "Phone registered" : "Settings saved", prefs });
  }

  if (action === "test") {
    if (!d[token]) return NextResponse.json({ ok: false, msg: "Phone is not registered yet" }, { status: 400 });
    await fs.mkdir(QUEUE, { recursive: true });
    await fs.writeFile(path.join(QUEUE, `test-${Date.now()}.json`), JSON.stringify({ token }), "utf8");
    return NextResponse.json({ ok: true, msg: "Test notification requested" });
  }

  if (action === "unregister") {
    delete d[token];
    await writeDevices(d);
    return NextResponse.json({ ok: true, msg: "Phone removed" });
  }

  return NextResponse.json({ ok: false, msg: "unknown action" }, { status: 400 });
}
