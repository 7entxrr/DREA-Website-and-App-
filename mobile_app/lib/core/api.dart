import 'dart:convert';

import 'package:http/http.dart' as http;

import 'format.dart';

double _d(dynamic v) => v is num ? v.toDouble() : double.tryParse('$v') ?? 0;
int _i(dynamic v) => v is num ? v.toInt() : int.tryParse('$v') ?? 0;
double? _dn(dynamic v) => v == null ? null : _d(v);

class Account {
  final int login, leverage;
  final String name, server, type, currency;
  final double balance, equity, margin, freeMargin, marginLevel, profit;
  Account.fromJson(Map<String, dynamic> j)
      : login = _i(j['login']),
        leverage = _i(j['leverage']),
        name = '${j['name'] ?? ''}',
        server = '${j['server'] ?? ''}',
        type = '${j['type'] ?? ''}',
        currency = '${j['currency'] ?? 'USD'}',
        balance = _d(j['balance']),
        equity = _d(j['equity']),
        margin = _d(j['margin']),
        freeMargin = _d(j['freeMargin']),
        marginLevel = _d(j['marginLevel']),
        profit = _d(j['profit']);
  double get credit => (equity - balance - profit).clamp(0, double.infinity).toDouble();
}

class Deal {
  final int deal, time;
  final String symbol, side, comment;
  final double volume, price, net;
  Deal.fromJson(Map<String, dynamic> j)
      : deal = _i(j['deal']),
        time = _i(j['time']),
        symbol = '${j['symbol']}',
        side = '${j['side']}',
        comment = '${j['comment'] ?? ''}',
        volume = _d(j['volume']),
        price = _d(j['price']),
        net = _d(j['net']);
}

class Today {
  final double realized;
  final double? ddPct, maxDDPct, maxDDUsd, maxDDAllPct, maxDDAllUsd;
  final int maxDDTime;
  Today.fromJson(Map<String, dynamic> j)
      : realized = _d(j['realized']),
        ddPct = _dn(j['ddPct']),
        maxDDPct = _dn(j['maxDDPct']),
        maxDDUsd = _dn(j['maxDDUsd']),
        maxDDAllPct = _dn(j['maxDDAllPct']),
        maxDDAllUsd = _dn(j['maxDDAllUsd']),
        maxDDTime = _i(j['maxDDTime']);
}

class Sym {
  final String symbol;
  final bool online, mixed, safe, locked, dayStop;
  final int digits, sig, dir, pos, nrec, npyr, mode, modeWanted, manualDir;
  /// side lock (Startrader site only): null = not available, 0 AUTO, 1 only BUY, 2 only SELL
  final int? lock;
  final double bid, ask, be, nextRec, nextPyr, floating, lots, tp;
  Sym.fromJson(Map<String, dynamic> j)
      : symbol = '${j['symbol']}',
        online = j['online'] == true,
        mixed = j['mixed'] == true,
        safe = j['safe'] != false,
        locked = j['locked'] == true,
        dayStop = j['dayStop'] == true,
        digits = _i(j['digits']),
        sig = _i(j['sig']),
        dir = _i(j['dir']),
        pos = _i(j['pos']),
        nrec = _i(j['nrec']),
        npyr = _i(j['npyr']),
        mode = _i(j['mode']),
        modeWanted = _i(j['modeWanted']),
        manualDir = _i(j['manualDir']),
        lock = j['lock'] == null ? null : _i(j['lock']),
        bid = _d(j['bid']),
        ask = _d(j['ask']),
        be = _d(j['be']),
        nextRec = _d(j['nextRec']),
        nextPyr = _d(j['nextPyr']),
        floating = _d(j['floating']),
        lots = _d(j['lots']),
        tp = _d(j['tp']);
}

class Position {
  final int ticket, time;
  final String symbol, type, comment;
  final double volume, open, current, sl, tp, profit, swap;
  final bool ours;
  Position.fromJson(Map<String, dynamic> j)
      : ticket = _i(j['ticket']),
        time = _i(j['time']),
        symbol = '${j['symbol']}',
        type = '${j['type']}',
        comment = '${j['comment'] ?? ''}',
        volume = _d(j['volume']),
        open = _d(j['open']),
        current = _d(j['current']),
        sl = _d(j['sl']),
        tp = _d(j['tp']),
        profit = _d(j['profit']),
        swap = _d(j['swap']),
        ours = j['ours'] == true;
}

class CopyAcc {
  final int login, positions;
  final double realized, floating, balance, equity, ageSec;
  CopyAcc.fromJson(Map<String, dynamic> j)
      : login = _i(j['login']),
        positions = _i(j['positions']),
        realized = _d(j['realized']),
        floating = _d(j['floating']),
        balance = _d(j['balance']),
        equity = _d(j['equity']),
        ageSec = _d(j['ageSec']);
}

class BridgeState {
  final List<CopyAcc> copies;

  /// realized today of this account + all copy accounts
  double get realizedAll => today.realized + copies.fold(0.0, (t, c) => t + c.realized);
  final int ts, serverTime;
  final bool connected, algo;
  final double pingMs;
  final Account account;
  final Today today;
  final List<Sym> symbols;
  final List<Position> positions;
  BridgeState.fromJson(Map<String, dynamic> j)
      : ts = _i(j['ts']),
        serverTime = _i(j['serverTime']),
        connected = (j['terminal']?['connected']) == true,
        algo = (j['terminal']?['algo']) == true,
        pingMs = _d(j['terminal']?['pingMs']),
        account = Account.fromJson(Map<String, dynamic>.from(j['account'] ?? {})),
        today = Today.fromJson(Map<String, dynamic>.from(j['today'] ?? {})),
        symbols = [for (final s in (j['symbols'] as List? ?? [])) Sym.fromJson(Map<String, dynamic>.from(s))],
        positions = [for (final p in (j['positions'] as List? ?? [])) Position.fromJson(Map<String, dynamic>.from(p))],
        copies = [for (final c in (j['copies'] as List? ?? [])) CopyAcc.fromJson(Map<String, dynamic>.from(c))] {
    curSymbol = account.currency.toUpperCase() == 'USD' ? r'$' : '${account.currency} ';
  }
}

class DayRow {
  final int day, trades;
  final double net;
  final double? balance, flow, maxDDPct, maxDDUsd;
  DayRow.fromJson(Map<String, dynamic> j)
      : day = _i(j['day']),
        trades = _i(j['trades']),
        net = _d(j['net']),
        balance = _dn(j['balance']),
        flow = _dn(j['flow']),
        maxDDPct = _dn(j['maxDDPct']),
        maxDDUsd = _dn(j['maxDDUsd']);
}

class SymTotal {
  final String symbol;
  final int trades;
  final double lots, net;
  SymTotal.fromJson(Map<String, dynamic> j)
      : symbol = '${j['symbol']}',
        trades = _i(j['trades']),
        lots = _d(j['lots']),
        net = _d(j['net']);
}

class HistoryData {
  final int from, to, trades, wins, losses, maxDDTime;
  final double realized;
  final double? startBalance, endBalance, deposits, maxDDPct, maxDDUsd;
  final bool capped;
  final List<SymTotal> bySymbol;
  final List<DayRow> days;
  final List<Deal> deals;
  HistoryData.fromJson(Map<String, dynamic> j)
      : from = _i(j['from']),
        to = _i(j['to']),
        trades = _i(j['trades']),
        wins = _i(j['wins']),
        losses = _i(j['losses']),
        maxDDTime = _i(j['maxDDTime']),
        realized = _d(j['realized']),
        startBalance = _dn(j['startBalance']),
        endBalance = _dn(j['endBalance']),
        deposits = _dn(j['deposits']),
        maxDDPct = _dn(j['maxDDPct']),
        maxDDUsd = _dn(j['maxDDUsd']),
        capped = j['capped'] == true,
        bySymbol = [for (final s in (j['bySymbol'] as List? ?? [])) SymTotal.fromJson(Map<String, dynamic>.from(s))],
        days = [for (final s in (j['days'] as List? ?? [])) DayRow.fromJson(Map<String, dynamic>.from(s))],
        deals = [for (final s in (j['deals'] as List? ?? [])) Deal.fromJson(Map<String, dynamic>.from(s))];
}

class CmdResult {
  final bool ok;
  final String msg;
  CmdResult(this.ok, this.msg);
}

/// Talks to the DREA website API (same endpoints the website uses).
class Api {
  Api(this.baseUrl);
  String baseUrl;
  final _client = http.Client();
  static const _headers = {'x-drea': '1'};

  Uri _u(String path, [Map<String, String>? q]) {
    final b = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    return Uri.parse('$b$path').replace(queryParameters: q);
  }

  /// raw = the 'state' JSON text, kept so the app can show the last data instantly on the next start
  Future<({BridgeState? state, String? error, int ageSec, String? raw})> state() async {
    try {
      final r = await _client.get(_u('/api/state'), headers: _headers).timeout(const Duration(seconds: 6));
      if (r.statusCode == 403) return (state: null, error: 'Server refused the request (403)', ageSec: 0, raw: null);
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      if (j['ok'] != true) return (state: null, error: '${j['error'] ?? 'No data from MT5'}', ageSec: 0, raw: null);
      final st = Map<String, dynamic>.from(j['state']);
      return (state: BridgeState.fromJson(st), error: null, ageSec: _i(j['ageSec']), raw: jsonEncode(st));
    } catch (e) {
      return (state: null, error: 'Cannot reach the server. Is Tailscale on?', ageSec: 0, raw: null);
    }
  }

  Future<({HistoryData? data, String? error})> history(String from, String to, {bool lite = false}) async {
    try {
      final r = await _client
          .get(_u('/api/history', {'from': from, 'to': to, if (lite) 'lite': '1'}), headers: _headers)
          .timeout(const Duration(seconds: 30));
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      if (j['ok'] != true) return (data: null, error: '${j['msg'] ?? 'Could not load history'}');
      return (data: HistoryData.fromJson(Map<String, dynamic>.from(j['data'])), error: null);
    } catch (e) {
      return (data: null, error: 'History failed to load');
    }
  }

  Future<CmdResult> command(Map<String, Object> body) async {
    try {
      final r = await _client
          .post(_u('/api/command'), headers: {..._headers, 'Content-Type': 'application/json'}, body: jsonEncode(body))
          .timeout(const Duration(seconds: 20));
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      return CmdResult(j['ok'] == true, '${j['msg'] ?? ''}');
    } catch (e) {
      return CmdResult(false, 'Could not send the command: no connection to the server');
    }
  }
}
