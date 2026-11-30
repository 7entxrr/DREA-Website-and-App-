import "server-only";
import { promises as fs, existsSync } from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import type { BridgeState, CommandRequest, CommandResponse, CopyAccount } from "./types";

const SUBDIR = "drea";

/** Usual Mac (Wine) locations of MT5's MQL5/Files folder. */
function candidateDirs(): string[] {
  const home = os.homedir();
  const mt5 = path.join("drive_c", "Program Files", "MetaTrader 5", "MQL5", "Files");
  return [
    path.join(home, "Library", "Application Support", "net.metaquotes.wine.metatrader5", mt5),
    path.join(home, "Library", "Application Support", "MetaTrader 5", "Bottles", "metatrader5", mt5),
    path.join(home, ".wine", mt5),
    path.join(home, ".mt5", mt5),
  ];
}

/** Resolve MQL5/Files: env var first, then the usual Wine locations. */
export function filesDir(): { dir: string | null; tried: string[] } {
  const env = (process.env.MT5_FILES_DIR || "").trim();
  const tried = env ? [env] : candidateDirs();
  for (const d of tried) if (existsSync(d)) return { dir: d, tried };
  return { dir: null, tried };
}

export async function readState(): Promise<{ state: BridgeState; ageSec: number; dir: string }> {
  const { dir, tried } = filesDir();
  if (!dir) {
    throw new Error(
      "MT5 MQL5/Files folder not found. Set MT5_FILES_DIR in .env.local. Checked: " + tried.join(" | ")
    );
  }
  const file = path.join(dir, SUBDIR, "state.json");
  let raw: string;
  try {
    raw = await fs.readFile(file, "latin1");
  } catch {
    throw new Error(`state.json not found (${file}). Is the DREA_Bridge service running in MT5?`);
  }
  // The bridge writes atomically, but retry once on a partial read just in case.
  let state: BridgeState;
  try {
    state = JSON.parse(raw);
  } catch {
    await new Promise((r) => setTimeout(r, 150));
    state = JSON.parse(await fs.readFile(file, "latin1"));
  }
  const ageSec = Math.max(0, Math.round(Date.now() / 1000 - state.ts));
  const copies = await readCopies();
  if (copies.length) state.copies = copies;
  if (lockEnabled()) {
    const locks = await readLocks();
    for (const s of state.symbols) s.lock = locks[s.symbol] ?? 0;
  }
  return { state, ageSec, dir };
}

/** Copy accounts (DREA_CopySlave writes slave_<login>.json into COPY_ACCOUNTS_DIR every 2 s). */
async function readCopies(): Promise<CopyAccount[]> {
  const dir = (process.env.COPY_ACCOUNTS_DIR || "").trim();
  if (!dir) return [];
  let names: string[];
  try {
    names = (await fs.readdir(dir)).filter((n) => /^slave_\d+\.json$/.test(n));
  } catch {
    return [];
  }
  const out: CopyAccount[] = [];
  for (const n of names.sort()) {
    try {
      const j = JSON.parse(await fs.readFile(path.join(dir, n), "latin1"));
      out.push({ ...j, ageSec: Math.max(0, Math.round(Date.now() / 1000 - Number(j.ts))) });
    } catch {
      /* file being rewritten: skip this round */
    }
  }
  return out;
}

const SYMBOL_RE = /^[A-Za-z0-9._#+-]{1,32}$/;
const KEY_RE = /^[A-Z_]{2,20}$/;

function clean(v: unknown): string {
  return String(v ?? "").replace(/[\r\n=]/g, "").trim();
}

export function validateCommand(c: CommandRequest): string | null {
  const actions = ["ping", "set", "reset", "mode", "dir", "close_position", "close_symbol", "close_all", "history", "lock"];
  if (!actions.includes(c.action)) return "unknown action";
  if (c.action === "lock" && !(lockEnabled() && ["0", "1", "2"].includes(clean(c.value)) && SYMBOL_RE.test(clean(c.symbol))))
    return "side lock not available here";
  if (["set", "reset", "mode", "dir", "close_symbol"].includes(c.action) && !SYMBOL_RE.test(clean(c.symbol)))
    return "invalid symbol";
  if (["set", "reset"].includes(c.action) && !KEY_RE.test(clean(c.key))) return "invalid setting";
  if (c.action === "set" && !Number.isFinite(Number(c.value))) return "value must be a number";
  if (c.action === "mode" && !["0", "1", "2"].includes(clean(c.value))) return "invalid mode";
  if (c.action === "dir" && !["0", "1", "2"].includes(clean(c.value))) return "invalid direction";
  if (c.action === "close_position" && !/^\d{1,20}$/.test(clean(c.ticket))) return "invalid ticket";
  if (c.action === "history" && !(/^\d{8}$/.test(clean(c.key)) && /^\d{8}$/.test(clean(c.value)))) return "invalid dates";
  return null;
}

/** Drop a command file for the bridge and wait for its result. */
export async function sendCommand(c: CommandRequest, timeoutMs = 10000): Promise<CommandResponse> {
  const { dir } = filesDir();
  if (!dir) return { ok: false, msg: "MT5 Files folder not found (set MT5_FILES_DIR)" };

  const cmdDir = path.join(dir, SUBDIR, "cmd");
  const resDir = path.join(dir, SUBDIR, "res");
  await fs.mkdir(cmdDir, { recursive: true });
  await fs.mkdir(resDir, { recursive: true });

  // time-prefixed so the bridge processes commands in order
  const id = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const lines = [
    `id=${id}`,
    `action=${clean(c.action)}`,
    c.symbol !== undefined ? `symbol=${clean(c.symbol)}` : "",
    c.key !== undefined ? `key=${clean(c.key)}` : "",
    c.value !== undefined ? `value=${clean(c.value)}` : "",
    c.ticket !== undefined ? `ticket=${clean(c.ticket)}` : "",
  ].filter(Boolean);

  const tmp = path.join(cmdDir, `${id}.tmp`);
  const final = path.join(cmdDir, `${id}.req`);
  await fs.writeFile(tmp, lines.join("\r\n") + "\r\n", "latin1");
  await fs.rename(tmp, final); // bridge only picks up *.req (MQL5 refuses to open .cmd files), so it never sees a half-written file

  const resFile = path.join(resDir, `${id}.json`);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 200));
    try {
      const raw = await fs.readFile(resFile, "latin1");
      const res = JSON.parse(raw) as { ok: boolean; msg: string; data?: unknown };
      await fs.unlink(resFile).catch(() => {});
      return { ok: res.ok, msg: res.msg, data: res.data };
    } catch {
      /* not ready yet */
    }
  }
  // No answer: remove the command if it was never picked up, so it can't fire later by surprise.
  const removed = await fs.unlink(final).then(() => true).catch(() => false);
  return removed
    ? { ok: false, msg: "The bridge did not answer (is the DREA_Bridge service stopped?). Command cancelled." }
    : { ok: false, pending: true, msg: "The command reached the bridge but no result came back. Check your positions." };
}

// ---- side lock (Startrader site): written through DREA_CopyMaster's control file ----
// COPY_ACCOUNTS_DIR = Common\Files\drea_copy, MASTER_LOGIN = account running DREA. CopyMaster turns
// ctl_<login>.txt lines into GlobalVariables (DREA_CTL_<symbol>_LOCK) and writes ctl_<login>.ack.
function lockEnabled(): boolean {
  return !!(process.env.COPY_ACCOUNTS_DIR || "").trim() && /^\d+$/.test((process.env.MASTER_LOGIN || "").trim());
}

async function readLocks(): Promise<Record<string, number>> {
  const dir = (process.env.COPY_ACCOUNTS_DIR || "").trim();
  try {
    return JSON.parse(await fs.readFile(path.join(dir, `lock_${(process.env.MASTER_LOGIN || "").trim()}.json`), "utf8"));
  } catch {
    return {};
  }
}

export async function setLock(symbol: string, value: number): Promise<CommandResponse> {
  const dir = (process.env.COPY_ACCOUNTS_DIR || "").trim();
  const login = (process.env.MASTER_LOGIN || "").trim();
  const ack = path.join(dir, `ctl_${login}.ack`);
  await fs.rm(ack, { force: true });
  const tmp = path.join(dir, `ctl_${login}.tmp`);
  await fs.writeFile(tmp, `DREA_CTL_${symbol}_LOCK=${value}\r\n`, "latin1");
  await fs.rename(tmp, path.join(dir, `ctl_${login}.txt`));
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 100));
    if (existsSync(ack)) {
      const locks = await readLocks();
      locks[symbol] = value;
      await fs.writeFile(path.join(dir, `lock_${login}.json`), JSON.stringify(locks), "utf8");
      const label = value === 1 ? "ONLY BUY" : value === 2 ? "ONLY SELL" : "AUTO";
      return { ok: true, msg: `${symbol} side lock = ${label}` };
    }
  }
  return { ok: false, msg: "MT5 did not confirm the side lock (is DREA_CopyMaster running?)" };
}
