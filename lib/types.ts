// Shape of MQL5/Files/drea/state.json written by the DREA_Bridge service.

export type SettingKey =
  | "INIT_LOT"
  | "FAV_LOT"
  | "FAV_STEP"
  | "FIRST_ADV"
  | "ADV_STEP"
  | "MULT"
  | "TRAIL_GAP"
  | "MIN_NET"
  | "MAX_REC"
  | "MAX_TOTAL_LOTS"
  | "MAX_REC_LOT"
  | "DD_ON"
  | "DD_PCT";

export interface SettingValue {
  value: number;
  override: boolean;
}

export interface SymbolState {
  symbol: string;
  /** side lock (Startrader site only): 0 AUTO, 1 every basket BUY, 2 every basket SELL */
  lock?: number;
  online: boolean;
  hb: number;
  digits: number;
  bid: number;
  ask: number;
  sig: number; // -1 sell, 0 wait, 1 buy
  dir: number; // -1 flat, 0 buy basket, 1 sell basket
  mixed: boolean;
  pos: number;
  nrec: number;
  npyr: number;
  be: number;
  recLots: number;
  nextRec: number;
  nextPyr: number;
  mode: number; // applied by EA: 0 RUN, 1 FINISH, 2 HALT
  modeWanted: number; // requested from website (or EA start mode)
  manualDir: number; // 0 AUTO, 1/2 next basket BUY/SELL (pending), 11/12 manual BUY/SELL basket running
  safe: boolean; // false = EA safety check blocking new orders (distance vs spread)
  locked: boolean; // EA locked to this symbol (CFG_LockSymbol)
  dayStop: boolean;
  floating: number;
  lots: number;
  tp: number;
  settings: Record<SettingKey, SettingValue>;
}

export interface Position {
  ticket: number;
  symbol: string;
  type: "buy" | "sell";
  volume: number;
  open: number;
  current: number;
  sl: number;
  tp: number;
  profit: number;
  swap: number;
  magic: number;
  comment: string;
  time: number;
  ours: boolean;
}

export interface ClosedDeal {
  deal: number;
  time: number;
  symbol: string;
  side: "buy" | "sell";
  volume: number;
  price: number;
  net: number;
  comment: string;
}

export interface BridgeState {
  ts: number;
  serverTime: number;
  bridge: string;
  terminal: { connected: boolean; algo: boolean; pingMs: number };
  account: {
    login: number;
    name: string;
    server: string;
    type: "real" | "demo" | "contest";
    currency: string;
    leverage: number;
    balance: number;
    equity: number;
    margin: number;
    freeMargin: number;
    marginLevel: number;
    profit: number;
  };
  today: {
    realized: number;
    closed: ClosedDeal[];
    /** current floating-loss drawdown, % of balance (newer bridge only) */
    ddPct?: number;
    /** today's max drawdown (resets at server midnight) */
    maxDDPct?: number;
    maxDDUsd?: number;
    maxDDTime?: number;
    /** all-time max drawdown for this account */
    maxDDAllPct?: number;
    maxDDAllUsd?: number;
    maxDDAllTime?: number;
  };
  symbols: SymbolState[];
  positions: Position[];
  /** copy accounts that mirror this one (set by the website from DREA_CopySlave summary files) */
  copies?: CopyAccount[];
}

export interface CopyAccount {
  login: number;
  currency: string;
  balance: number;
  equity: number;
  floating: number;
  realized: number;
  closed: number;
  positions: number;
  algo: boolean;
  ageSec: number;
}

export interface StateResponse {
  ok: boolean;
  error?: string;
  dir?: string;
  ageSec?: number;
  stale?: boolean;
  state?: BridgeState;
}

export type CommandAction =
  | "ping"
  | "set"
  | "reset"
  | "mode"
  | "history"
  | "dir"
  | "close_position"
  | "close_symbol"
  | "close_all"
  | "lock";

export interface CommandRequest {
  action: CommandAction;
  symbol?: string;
  key?: string;
  value?: string | number;
  ticket?: number | string;
}

export interface CommandResponse {
  ok: boolean;
  msg: string;
  pending?: boolean;
  data?: unknown;
}

/** Closed-trade history for a date range (from the bridge "history" command). */
export interface HistoryData {
  from: number; // yyyymmdd (server day)
  to: number;
  realized: number;
  /** balance at start of first day / end of last day (server days); credit/bonus not included */
  startBalance?: number;
  endBalance?: number;
  /** deposits minus withdrawals in the range */
  deposits?: number;
  trades: number;
  wins: number;
  losses: number;
  maxDDPct: number | null;
  maxDDUsd: number | null;
  maxDDTime: number;
  ddDays: number;
  capped: boolean;
  bySymbol: { symbol: string; trades: number; lots: number; net: number }[];
  days: {
    day: number;
    trades: number;
    net: number;
    /** balance at the end of that day */
    balance?: number;
    /** deposits/withdrawals that day */
    flow?: number;
    maxDDPct: number | null;
    maxDDUsd: number | null;
  }[];
  deals: ClosedDeal[];
}

export interface HistoryResponse {
  ok: boolean;
  msg?: string;
  data?: HistoryData;
}
