// Aura notifier: watches the DREA bridge on the VPS and sends Firebase push notifications.
// Read-only: it never sends trade commands. Node 18+ (uses global fetch + crypto). No npm deps.
//
// env:
//   STATE_FILE  MQL5/Files/drea/state.json
//   MT5_DIR     MetaTrader 5 folder (for logs)
//   WEB         website base, default http://127.0.0.1:3000
//   NOTIFY_DIR  devices.json / queue / notifier-state.json / inbox.json
//   SA_FILE     Firebase service-account JSON

import { promises as fs, readFileSync, existsSync, statSync, openSync, readSync, closeSync, readdirSync } from "fs";
import path from "path";
import crypto from "crypto";

const STATE_FILE = process.env.STATE_FILE;
const MT5_DIR = process.env.MT5_DIR;
const WEB = process.env.WEB || "http://127.0.0.1:3000";
const DIR = process.env.NOTIFY_DIR || "/home/trader/drea-notify";
const SA_FILE = process.env.SA_FILE || path.join(DIR, "service-account.json");
const DEVICES = path.join(DIR, "devices.json");
const QUEUE = path.join(DIR, "queue");
const PSTATE = path.join(DIR, "notifier-state.json");
const INBOX = path.join(DIR, "inbox.json");

const DEFAULT_PREFS = {
  critical: true, tp: true, money: true, finish: true, daily: true, sl: true, trail: true, rec: true,
  ddLevels: [10, 20, 30], marginLevel: 300, quietStart: "", quietEnd: "",
};

const log = (...a) => console.log(new Date().toISOString(), ...a);
const now = () => Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- formatting
const fmt = (v, d = 2) =>
  Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
// account currency: "$" for USD, "USC " for cent accounts (set from every state read)
let CUR = "$";
const money = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + CUR + fmt(Math.abs(v));
const usd = (v) => CUR + fmt(v);
const two = (n) => String(n).padStart(2, "0");
/** server epoch -> yyyymmdd of the server day */
const dayKey = (serverEpoch) => {
  const d = new Date(serverEpoch * 1000);
  return `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}`;
};
const prevDayKey = (k) => {
  const d = new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)) - 86400000);
  return `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}`;
};
const prettyDay = (k) => {
  const d = new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)));
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

// ---------------------------------------------------------------- persistent state
let P = { lastReportDay: "", seen: [], depDay: "", depVal: null, started: 0 };
try {
  P = { ...P, ...JSON.parse(readFileSync(PSTATE, "utf8")) };
} catch {}
let seen = new Set(P.seen);
async function saveP() {
  P.seen = [...seen].slice(-4000);
  const tmp = PSTATE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(P), "utf8");
  await fs.rename(tmp, PSTATE);
}

// ---------------------------------------------------------------- devices
function devices() {
  try {
    const d = JSON.parse(readFileSync(DEVICES, "utf8"));
    for (const k of Object.keys(d)) d[k].prefs = { ...DEFAULT_PREFS, ...(d[k].prefs || {}) };
    return d;
  } catch {
    return {};
  }
}
async function dropDevice(token) {
  try {
    const d = JSON.parse(readFileSync(DEVICES, "utf8"));
    delete d[token];
    await fs.writeFile(DEVICES, JSON.stringify(d, null, 2), "utf8");
    log("removed dead token", token.slice(0, 12));
  } catch {}
}

/** quiet hours are IST "HH:MM" pairs; only non-critical pushes are held back */
function inQuiet(prefs) {
  if (!prefs.quietStart || !prefs.quietEnd) return false;
  const ist = new Date(now() + 5.5 * 3600000);
  const m = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const [a, b] = [prefs.quietStart, prefs.quietEnd].map((s) => +s.slice(0, 2) * 60 + +s.slice(3, 5));
  return a <= b ? m >= a && m < b : m >= a || m < b;
}

// ---------------------------------------------------------------- Firebase (HTTP v1, JWT signed locally)
let SA = null;
let tokenCache = { tok: "", exp: 0 };
function loadSA() {
  if (SA) return SA;
  if (!existsSync(SA_FILE)) return null;
  SA = JSON.parse(readFileSync(SA_FILE, "utf8"));
  return SA;
}
async function accessToken() {
  const sa = loadSA();
  if (!sa) throw new Error("service-account.json missing");
  if (tokenCache.tok && tokenCache.exp > now() + 60000) return tokenCache.tok;
  const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
  const iat = Math.floor(now() / 1000);
  const head = b64({ alg: "RS256", typ: "JWT" });
  const claim = b64({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat,
    exp: iat + 3600,
  });
  const sig = crypto.createSign("RSA-SHA256").update(`${head}.${claim}`).sign(sa.private_key).toString("base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("oauth failed: " + JSON.stringify(j).slice(0, 200));
  tokenCache = { tok: j.access_token, exp: now() + (j.expires_in || 3600) * 1000 };
  return tokenCache.tok;
}
async function fcm(token, data) {
  const sa = loadSA();
  if (!sa) {
    log("no service account yet, skipped:", data.title);
    return;
  }
  const strData = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { token, data: strData, android: { priority: "HIGH", ttl: "86400s" } } }),
  });
  if (!r.ok) {
    const t = await r.text();
    log("fcm error", r.status, t.slice(0, 200));
    if (r.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(t)) await dropDevice(token);
  }
}

// ---------------------------------------------------------------- notify
// every kind has its own Android channel in the app, each with its own sound
const CHANNEL = { critical: "critical", ok: "ok", tp: "tp", sl: "sl", trail: "trail", rec: "rec", money: "money", finish: "finish", daily: "daily", test: "test" };
let inbox = [];
try {
  inbox = JSON.parse(readFileSync(INBOX, "utf8"));
} catch {}

/**
 * kind: critical | ok (critical resolved) | tp | money | finish | daily | test
 * msg: { title, body, lines?, route?, day?, tag? }
 * filter(prefs) -> bool, optional per-device extra check (e.g. its own DD levels)
 */
async function notify(kind, msg, filter, onlyToken, isTest = false) {
  const id = crypto.randomBytes(6).toString("hex");
  const data = {
    id,
    type: kind,
    channel: CHANNEL[kind] || "info",
    title: msg.title,
    body: msg.body,
    lines: msg.lines || [],
    route: msg.route || "home",
    day: msg.day || "",
    tag: msg.tag || id,
    ts: String(now()),
  };
  const prefKey = kind === "ok" ? "critical" : kind;
  const devs = devices();
  let sent = 0;
  for (const [token, dev] of Object.entries(devs)) {
    if (onlyToken && token !== onlyToken) continue;
    const p = dev.prefs;
    if (!isTest && kind !== "test" && p[prefKey] === false) continue;
    if (filter && !filter(p)) continue;
    if (["tp", "money", "finish", "sl", "trail", "rec"].includes(kind) && inQuiet(p)) continue;
    try {
      await fcm(token, data);
      sent++;
    } catch (e) {
      log("send failed", e.message);
    }
  }
  log(`[${kind}] ${msg.title} — ${msg.body} (to ${sent})`);
  if (kind !== "test" && !isTest) {
    inbox.unshift({ id, kind, title: msg.title, body: msg.body, lines: data.lines, route: data.route, day: data.day, ts: now() });
    inbox = inbox.slice(0, 150);
    fs.writeFile(INBOX, JSON.stringify(inbox), "utf8").catch(() => {});
  }
}

// ---------------------------------------------------------------- data sources
function readState() {
  try {
    const st = JSON.parse(readFileSync(STATE_FILE, "latin1"));
    const c = String(st?.account?.currency || "USD").toUpperCase();
    CUR = c === "USD" ? "$" : `${c} `;
    return st;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- every close (SL / trailing / manual) and every new lot
// today's closed deals and open positions come with every state read (2 s), so these arrive fast
const seenClose = new Set();
const seenPos = new Set();
let firstLive = true;
async function checkLive(s) {
  const closed = s.today?.closed || [];
  const pos = s.positions || [];
  if (firstLive) {
    for (const d of closed) seenClose.add(d.deal);
    for (const x of pos) seenPos.add(x.ticket);
    firstLive = false;
    return;
  }
  for (const d of [...closed].reverse()) {
    if (seenClose.has(d.deal)) continue;
    seenClose.add(d.deal);
    if (/^\[tp/i.test(d.comment || "")) continue; // basket TP has its own grouped notification
    const sl = /^\[sl/i.test(d.comment || "");
    const side = d.side === "buy" ? "SELL" : "BUY"; // the exit deal is opposite to the position
    await notify("sl", {
      title: `${d.net >= 0 ? "✅" : "🔻"} ${d.symbol} ${side} ${fmt(d.volume)} closed${sl ? " by SL" : ""}`,
      body: `${money(d.net)} net @ ${d.price}${sl ? " · trailing stop hit" : ""} · realized today ${money(s.today?.realized ?? 0)}`,
      route: "history",
      tag: `sl:${d.deal}`,
    });
  }
  for (const x of pos) {
    if (seenPos.has(x.ticket)) continue;
    seenPos.add(x.ticket);
    if (!x.ours) continue;
    const c = x.comment || "";
    const kind = /\|PYR/.test(c) ? "trail" : /\|REC/.test(c) ? "rec" : /\|SEED/.test(c) ? "trail" : null;
    if (!kind) continue;
    const what = /\|PYR/.test(c) ? "Trailing lot" : /\|REC/.test(c) ? "Recovery lot" : "New basket (SEED)";
    await notify(kind, {
      title: `${kind === "rec" ? "🧯" : "📈"} ${x.symbol} ${what}: ${x.type.toUpperCase()} ${fmt(x.volume)}`,
      body: `@ ${x.open} · ${pos.filter((y) => y.symbol === x.symbol && y.ours).length} open on ${x.symbol}`,
      route: "positions",
      tag: `pos:${x.ticket}`,
    });
  }
  if (seenClose.size > 5000) seenClose.clear();
}
async function history(from, to) {
  try {
    const r = await fetch(`${WEB}/api/history?from=${from}&to=${to}`, { headers: { "x-drea": "1" } });
    const j = await r.json();
    return j.ok ? j.data : null;
  } catch {
    return null;
  }
}

// tail MT5 logs (UTF-16LE) for lines the state file can't show
const tails = {};
function newLogLines(dir) {
  try {
    const files = readdirSync(dir).filter((f) => f.endsWith(".log"));
    if (!files.length) return [];
    files.sort((a, b) => statSync(path.join(dir, b)).mtimeMs - statSync(path.join(dir, a)).mtimeMs);
    const f = path.join(dir, files[0]);
    const size = statSync(f).size;
    const t = tails[dir];
    if (!t || t.file !== f || size < t.pos) {
      tails[dir] = { file: f, pos: size }; // start at the end: never replay old lines
      return [];
    }
    if (size === t.pos) return [];
    const len = Math.min(size - t.pos, 4 * 1024 * 1024);
    const buf = Buffer.alloc(len);
    const fd = openSync(f, "r");
    readSync(fd, buf, 0, len, t.pos);
    closeSync(fd);
    t.pos += len - (len % 2);
    return buf.toString("utf16le").split(/\r?\n/).filter(Boolean);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- watchers
const flags = {}; // condition -> { since, fired }
const cool = {}; // key -> last fired ms
function cooled(key, ms) {
  if (cool[key] && now() - cool[key] < ms) return false;
  cool[key] = now();
  return true;
}
/** condition held for holdMs -> fire once; when it clears after firing -> resolved callback */
async function sustained(key, active, holdMs, onFire, onClear) {
  const f = (flags[key] ??= { since: 0, fired: false });
  if (active) {
    if (!f.since) f.since = now();
    if (!f.fired && now() - f.since >= holdMs) {
      f.fired = true;
      await onFire();
    }
  } else {
    if (f.fired && onClear) await onClear();
    f.since = 0;
    f.fired = false;
  }
}

const ddFired = {}; // token -> Set(levels)
const marginFired = {}; // token -> bool
let prevPos = {};
let prevSafe = {};
let lastHist = 0;
let tpGroups = {}; // symbol -> { net, n, lots, last }
let firstHist = true;

async function checkState(s) {
  const ageSec = Math.round(now() / 1000 - s.ts);
  const fresh = ageSec <= 120;
  await sustained("bridge", !fresh, 0,
    () => notify("critical", { title: "⚠️ Dashboard not updating", body: `MT5 bridge has not written data for ${ageSec}s. MT5 or the VPS may be stuck.`, tag: "bridge" }),
    () => notify("ok", { title: "✅ Dashboard updating again", body: "MT5 bridge is live again.", tag: "bridge" }));
  if (!fresh) return;

  const t = s.terminal || {};
  await sustained("conn", !t.connected, 45000,
    () => notify("critical", { title: "🔴 Broker disconnected", body: `Account #${s.account.login} lost its connection to ${s.account.server}. EAs cannot trade.`, tag: "conn" }),
    () => notify("ok", { title: "✅ Broker connected again", body: `#${s.account.login} is back online.`, tag: "conn" }));
  await sustained("algo", !t.algo, 15000,
    () => notify("critical", { title: "🔴 Algo Trading is OFF", body: "MT5 Algo Trading was switched off. The EAs will not open, trail or close trades.", tag: "algo" }),
    () => notify("ok", { title: "✅ Algo Trading ON", body: "EAs are allowed to trade again.", tag: "algo" }));

  const syms = s.symbols || [];
  // EAs beat on ticks: if every pair is quiet the market is closed (weekend) or the broker is down,
  // so only flag a pair when another pair is still beating.
  const anyBeating = syms.some((y) => s.ts - y.hb <= 30);
  for (const x of syms) {
    const hbAge = s.ts - x.hb;
    await sustained(`ea:${x.symbol}`, t.connected && anyBeating && hbAge > 90, 0,
      () => notify("critical", { title: `🟠 ${x.symbol} EA offline`, body: `No heartbeat for ${Math.round(hbAge)}s. Recovery and trailing on ${x.symbol} are paused.`, route: "pairs", tag: `ea:${x.symbol}` }),
      () => notify("ok", { title: `✅ ${x.symbol} EA back online`, body: "Heartbeat is normal again.", route: "pairs", tag: `ea:${x.symbol}` }));

    // EA safety block held for 5 min (spread too wide etc.), at most every 6 h per pair
    await sustained(`safe:${x.symbol}`, x.online && x.safe === false, 5 * 60000, async () => {
      if (cooled(`safe:${x.symbol}`, 6 * 3600000))
        await notify("critical", { title: `🟠 ${x.symbol} safety halt`, body: "EA is blocking new orders for 5+ minutes (recovery step too small for the current spread).", route: "pairs", tag: `safe:${x.symbol}` });
    });
    if (x.dayStop && !prevSafe[`day:${x.symbol}`] && cooled(`day:${x.symbol}:${dayKey(s.serverTime)}`, 86400000))
      await notify("critical", { title: `⛔ ${x.symbol} day stop`, body: "The EA hit its drawdown guard and stopped trading this pair for today.", route: "pairs", tag: `day:${x.symbol}` });
    prevSafe[`day:${x.symbol}`] = x.dayStop;

    // FINISH pair fully closed
    const was = prevPos[x.symbol];
    if ((x.mode === 1 || x.modeWanted === 1) && was > 0 && x.pos === 0)
      await notify("finish", { title: `🏁 ${x.symbol} finished`, body: `FINISH mode: the last basket closed. No open positions, no new SEED.`, route: "pairs", tag: `fin:${x.symbol}` });
    prevPos[x.symbol] = x.pos;
  }

  // drawdown levels and margin level, each phone with its own limits
  const dd = s.today?.ddPct ?? (s.account.balance > 0 ? (Math.max(0, -s.account.profit) / s.account.balance) * 100 : 0);
  const acc = s.account;
  for (const [token, dev] of Object.entries(devices())) {
    const p = dev.prefs;
    const fired = (ddFired[token] ??= new Set());
    for (const lvl of p.ddLevels) {
      if (dd >= lvl && !fired.has(lvl)) {
        fired.add(lvl);
        await notify("critical", {
          title: `📉 Drawdown ${fmt(dd)}%`,
          body: `Crossed your ${lvl}% alert. Floating ${money(acc.profit)} on balance ${usd(acc.balance)} · equity ${usd(acc.equity)}.`,
          route: "positions",
          tag: "dd",
        }, null, token);
      } else if (dd < lvl - 2) fired.delete(lvl);
    }
    if (acc.margin > 0 && acc.marginLevel < p.marginLevel && !marginFired[token]) {
      marginFired[token] = true;
      await notify("critical", {
        title: `⚠️ Margin level ${fmt(acc.marginLevel, 0)}%`,
        body: `Below your ${p.marginLevel}% alert. Free margin ${usd(acc.freeMargin)}.`,
        route: "positions",
        tag: "margin",
      }, null, token);
    } else if (acc.margin === 0 || acc.marginLevel > p.marginLevel * 1.25) marginFired[token] = false;
  }
}

async function checkLogs() {
  if (!MT5_DIR) return;
  for (const line of newLogLines(path.join(MT5_DIR, "logs"))) {
    const m = line.match(/authorization on (\S+) failed \(([^)]+)\)/);
    if (m && cooled("auth", 10 * 60000))
      await notify("critical", { title: "🔴 Broker login failed", body: `${m[1]}: ${m[2]}. Trading is stopped until the account can log in.`, tag: "auth" });
    if (/\[Trade disabled\]/.test(line) && cooled("tdis", 30 * 60000))
      await notify("critical", { title: "⛔ Broker disabled trading", body: "Orders are rejected with 'Trade disabled'. Check the MT5 mailbox and contact the broker.", tag: "tdis" });
  }
  let limitHits = 0;
  for (const line of newLogLines(path.join(MT5_DIR, "MQL5", "logs"))) if (/Modify limit reached/.test(line)) limitHits++;
  if (limitHits) {
    const f = (flags.limit ??= { hits: [] });
    f.hits.push(...Array(limitHits).fill(now()));
    f.hits = f.hits.filter((t) => now() - t < 10 * 60000);
    if (f.hits.length >= 3 && cooled("limit", 3600000))
      await notify("critical", { title: "🟠 EA request limit hit", body: "The EA keeps reaching its modify limit (20/min). The broker may flag the account for hyperactivity.", tag: "limit" });
  }
}

async function checkHistory(s) {
  if (now() - lastHist < 20000) return;
  lastHist = now();
  const k = dayKey(s.serverTime);
  const h = await history(k, k);
  if (!h) return;

  // basket closed at TP: group new TP exits per pair, send once the burst is over
  for (const d of h.deals) {
    if (seen.has(d.deal)) continue;
    seen.add(d.deal);
    if (firstHist) continue; // never replay old trades on start
    if (!/^\[tp/i.test(d.comment || "")) continue;
    const g = (tpGroups[d.symbol] ??= { net: 0, n: 0, lots: 0, first: now(), last: 0 });
    g.net += d.net;
    g.n += 1;
    g.lots += d.volume;
    g.last = now();
  }
  firstHist = false;

  // deposits / withdrawals for the server day
  if (P.depDay !== k) {
    P.depDay = k;
    P.depVal = P.depVal === null ? h.deposits ?? 0 : 0;
  }
  const dep = h.deposits ?? 0;
  const delta = dep - (P.depVal ?? 0);
  if (Math.abs(delta) >= 0.01) {
    P.depVal = dep;
    await notify("money", {
      title: delta > 0 ? `💰 Deposit ${money(delta)}` : `🏧 Withdrawal ${money(delta)}`,
      body: `Balance is now ${usd(s.account.balance)} · equity ${usd(s.account.equity)}.`,
      tag: `dep:${Date.now()}`,
    });
  }
  await saveP();
}

async function flushTp(s) {
  for (const [sym, g] of Object.entries(tpGroups)) {
    if (now() - g.last < 10000 && now() - g.first < 60000) continue; // still closing
    delete tpGroups[sym];
    const x = (s?.symbols || []).find((y) => y.symbol === sym);
    await notify("tp", {
      title: `🎯 ${sym} basket closed at TP`,
      body: `${money(g.net)} net · ${g.n} position${g.n > 1 ? "s" : ""} · ${fmt(g.lots)} lot`,
      lines: [`Realized today: ${money(s?.today?.realized ?? 0)}`, x ? `Mode now: ${["RUN", "FINISH", "HALT"][x.mode] ?? "?"}` : ""].filter(Boolean),
      route: "history",
      tag: `tp:${sym}:${Date.now()}`,
    });
  }
}

// ---------------------------------------------------------------- daily report
function stats(h) {
  const asc = [...h.deals].sort((a, b) => a.time - b.time);
  const wins = asc.filter((d) => d.net >= 0);
  const losses = asc.filter((d) => d.net < 0);
  const gw = wins.reduce((t, d) => t + d.net, 0);
  const gl = -losses.reduce((t, d) => t + d.net, 0);
  return {
    winRate: asc.length ? (wins.length / asc.length) * 100 : null,
    wins: wins.length,
    losses: losses.length,
    pf: gl > 0 ? gw / gl : null,
    best: asc.length ? Math.max(...asc.map((d) => d.net)) : null,
    worst: asc.length ? Math.min(...asc.map((d) => d.net)) : null,
  };
}

async function dailyReport(day) {
  const h = await history(day, day);
  if (!h) return false;
  if (h.trades === 0 && !h.deposits) {
    log("daily report skipped (no activity)", day);
    return true;
  }
  const st = stats(h);
  const base = (h.startBalance ?? 0) + Math.max(0, h.deposits ?? 0);
  const ret = base > 0 ? (h.realized / base) * 100 : null;
  const pairs = [...h.bySymbol].sort((a, b) => b.net - a.net);
  const lines = [
    `P/L  ${money(h.realized)}${ret === null ? "" : `  (${ret >= 0 ? "+" : ""}${fmt(ret)}%)`}`,
    `Balance  ${usd(h.startBalance ?? 0)} → ${usd(h.endBalance ?? 0)}`,
    ...(h.deposits ? [`${h.deposits > 0 ? "Deposits" : "Withdrawals"}  ${money(h.deposits)}`] : []),
    `Trades  ${h.trades} · win ${st.winRate === null ? "—" : fmt(st.winRate, 0) + "%"} (${st.wins}/${st.losses})`,
    `Max DD  ${h.maxDDPct === null ? "—" : fmt(h.maxDDPct) + "%"}${h.maxDDUsd ? ` (${money(-h.maxDDUsd)})` : ""}`,
    ...pairs.map((p) => `${p.symbol}  ${money(p.net)} · ${p.trades} trades`),
  ];
  await notify("daily", {
    title: `📊 Daily report · ${prettyDay(day)}`,
    body: `${money(h.realized)}${ret === null ? "" : ` (${ret >= 0 ? "+" : ""}${fmt(ret)}%)`} · ${h.trades} trades · win ${st.winRate === null ? "—" : fmt(st.winRate, 0) + "%"} · max DD ${h.maxDDPct === null ? "—" : fmt(h.maxDDPct) + "%"}`,
    lines,
    route: "report",
    day,
    tag: `daily:${day}`,
  });
  return true;
}

async function checkDaily(s) {
  const today = dayKey(s.serverTime);
  if (!P.lastReportDay) {
    P.lastReportDay = prevDayKey(today); // first start: don't send an old report
    await saveP();
    return;
  }
  const secOfDay = s.serverTime % 86400;
  const yesterday = prevDayKey(today);
  // server midnight + 3 min (= 03:33 IST in winter), catch up for 12 h if the notifier was down
  if (P.lastReportDay < yesterday && secOfDay >= 180 && secOfDay < 12 * 3600) {
    if (await dailyReport(yesterday)) {
      P.lastReportDay = yesterday;
      await saveP();
    }
  } else if (P.lastReportDay < yesterday && secOfDay >= 12 * 3600) {
    P.lastReportDay = yesterday;
    await saveP();
  }
}

// ---------------------------------------------------------------- queue (test pushes, manual report)
async function checkQueue() {
  let files = [];
  try {
    files = readdirSync(QUEUE).filter((f) => f.endsWith(".json"));
  } catch {
    return;
  }
  for (const f of files) {
    const p = path.join(QUEUE, f);
    let q = {};
    try {
      q = JSON.parse(readFileSync(p, "utf8"));
    } catch {}
    await fs.unlink(p).catch(() => {});
    if (f.startsWith("test-") && q.token)
    {
      // one test per kind, 2 s apart, so every sound can be heard
      const tests = [
        ["test", "🔔 Aura notifications are on", "Test: every kind below has its own sound."],
        ["trail", "📈 Test: trailing lot opened", "BUY 0.01 · sound for every trailing / SEED lot"],
        ["rec", "🧯 Test: recovery lot opened", "SELL 0.02 · sound for every recovery lot"],
        ["sl", "✅ Test: position closed by SL", "+1.20 net · sound for every SL / trailing close"],
        ["tp", "🎯 Test: basket closed at TP", "+5.00 net · sound for basket TP"],
        ["money", "💰 Test: deposit", "sound for deposits / withdrawals"],
        ["finish", "🏁 Test: pair finished", "sound for FINISH done"],
        ["daily", "📊 Test: daily report", "sound for the daily report"],
        ["critical", "⚠️ Test: critical alert", "sound for disconnects, Algo OFF, drawdown, margin"],
      ];
      for (const [k, t, b] of tests) {
        await notify(k, { title: t, body: b, tag: `test:${k}:${Date.now()}` }, null, q.token, true);
        await sleep(2500);
      }
    }
    if (f.startsWith("report-") && q.day && /^\d{8}$/.test(q.day)) await dailyReport(q.day);
  }
}

// ---------------------------------------------------------------- main loop
async function main() {
  await fs.mkdir(QUEUE, { recursive: true });
  log("notifier started; service account", loadSA() ? "found" : "MISSING (pushes will be skipped)");
  // prime log tails at the end of the files
  if (MT5_DIR) {
    newLogLines(path.join(MT5_DIR, "logs"));
    newLogLines(path.join(MT5_DIR, "MQL5", "logs"));
  }
  for (;;) {
    try {
      const s = readState();
      if (s) {
        if (!Object.keys(prevPos).length) for (const x of s.symbols || []) prevPos[x.symbol] = x.pos;
        await checkState(s);
        await checkLive(s);
        await checkHistory(s);
        await flushTp(s);
        await checkDaily(s);
      } else {
        await sustained("bridge", true, 120000,
          () => notify("critical", { title: "⚠️ Dashboard not updating", body: "state.json cannot be read. MT5 or the bridge may be down.", tag: "bridge" }),
          null);
      }
      await checkLogs();
      await checkQueue();
    } catch (e) {
      log("loop error", e.stack || e.message);
    }
    await sleep(2000);
  }
}
main();
