import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'format.dart';

const defaultServer = 'https://drea.tail84d252.ts.net';

enum RangeId { today, yesterday, d7, d30, custom }

const rangeLabels = {
  RangeId.today: 'Today',
  RangeId.yesterday: 'Yesterday',
  RangeId.d7: '7 days',
  RangeId.d30: '30 days',
  RangeId.custom: 'Custom',
};

/// Live app state: polls /api/state, keeps today's + chosen-range history.
class Store extends ChangeNotifier {
  Store() : api = Api(defaultServer);

  final Api api;
  String server = defaultServer;
  double inrRate = 100;

  BridgeState? state;
  String? error;
  int ageSec = 0;
  DateTime? lastOk;

  HistoryData? todayHist;
  /// last 400 days, summary only (days + per-pair totals), for the prop challenge card
  HistoryData? allHist;
  HistoryData? rangeHist;
  String? rangeErr;
  bool rangeLoading = false;
  RangeId range = RangeId.today;
  DateTime? customFrom, customTo;

  Timer? _poll, _histPoll;
  bool _busy = false;
  int _fails = 0;
  DateTime? _savedAt;
  int _rangeReq = 0;

  Future<void> init() async {
    try {
      final p = await SharedPreferences.getInstance();
      server = p.getString('server') ?? defaultServer;
      // show the last known data immediately while the first live request is on its way
      final cached = p.getString('lastState');
      if (cached != null) {
        try {
          state = BridgeState.fromJson(Map<String, dynamic>.from(jsonDecode(cached)));
          ageSec = 999; // not live until the server answers
          notifyListeners();
        } catch (_) {}
      }
      inrRate = p.getDouble('inrRate') ?? 100;
    } catch (_) {}
    api.baseUrl = server;
    start();
  }

  void start() {
    _poll?.cancel();
    _histPoll?.cancel();
    refresh();
    // live data as fast as the network allows (a new request starts as soon as the last one answers)
    _poll = Timer.periodic(const Duration(milliseconds: 300), (_) => refresh());
    _histPoll = Timer.periodic(const Duration(seconds: 5), (t) {
      loadToday();
      if (t.tick % 12 == 1) loadAll();
      if (rangeIncludesToday && t.tick % 2 == 0) loadRange(silent: true);
    });
  }

  void stop() {
    _poll?.cancel();
    _histPoll?.cancel();
  }

  Future<void> refresh() async {
    if (_busy) return;
    _busy = true;
    final r = await api.state();
    _busy = false;
    if (r.state != null) {
      final first = lastOk == null;
      state = r.state;
      error = null;
      _fails = 0;
      ageSec = r.ageSec;
      final now = DateTime.now();
      if (r.raw != null && (_savedAt == null || now.difference(_savedAt!).inSeconds >= 10)) {
        _savedAt = now;
        SharedPreferences.getInstance().then((p) => p.setString('lastState', r.raw!)).catchError((_) => true);
      }
      lastOk = now;
      if (first) {
        loadToday();
        loadRange();
        loadAll();
      }
    } else {
      // a single dropped request (phone network blip) keeps the last data on screen
      _fails++;
      if (_fails >= 3 || state == null) error = r.error;
    }
    notifyListeners();
  }

  int get serverNow => state?.serverTime ?? DateTime.now().millisecondsSinceEpoch ~/ 1000;
  String get todayKey => dayKey(serverNow);
  bool get live => state != null && error == null && ageSec <= 5;

  Future<void> loadAll() async {
    if (state == null) return;
    final r = await api.history(dayKey(serverNow, -399), todayKey, lite: true);
    if (r.data != null) {
      allHist = r.data;
      notifyListeners();
    }
  }

  Future<void> loadToday() async {
    if (state == null) return;
    final k = todayKey;
    final r = await api.history(k, k);
    if (r.data != null) {
      todayHist = r.data;
      notifyListeners();
    }
  }

  (String, String) get rangeKeys {
    final n = serverNow;
    switch (range) {
      case RangeId.today:
        return (dayKey(n), dayKey(n));
      case RangeId.yesterday:
        return (dayKey(n, -1), dayKey(n, -1));
      case RangeId.d7:
        return (dayKey(n, -6), dayKey(n));
      case RangeId.d30:
        return (dayKey(n, -29), dayKey(n));
      case RangeId.custom:
        String k(DateTime d) => '${d.year}${two(d.month)}${two(d.day)}';
        final a = customFrom ?? DateTime.fromMillisecondsSinceEpoch((n - 6 * 86400) * 1000, isUtc: true);
        final b = customTo ?? DateTime.fromMillisecondsSinceEpoch(n * 1000, isUtc: true);
        return a.isAfter(b) ? (k(b), k(a)) : (k(a), k(b));
    }
  }

  bool get rangeIncludesToday => rangeKeys.$2.compareTo(todayKey) >= 0;
  bool get multiDay => rangeKeys.$1 != rangeKeys.$2;

  void setRange(RangeId r) {
    range = r;
    rangeHist = null;
    notifyListeners();
    loadRange();
  }

  void setCustom(DateTime from, DateTime to) {
    customFrom = from;
    customTo = to;
    range = RangeId.custom;
    rangeHist = null;
    notifyListeners();
    loadRange();
  }

  Future<void> loadRange({bool silent = false}) async {
    if (state == null) return;
    final n = ++_rangeReq;
    if (!silent) {
      rangeLoading = true;
      notifyListeners();
    }
    final (f, t) = rangeKeys;
    final r = await api.history(f, t);
    if (n != _rangeReq) return;
    rangeLoading = false;
    if (r.data != null) {
      rangeHist = r.data;
      rangeErr = null;
    } else {
      rangeErr = r.error;
    }
    notifyListeners();
  }

  Future<CmdResult> send(Map<String, Object> body) async {
    final r = await api.command(body);
    refresh();
    return r;
  }

  Future<void> saveSettings(String newServer, double newRate) async {
    server = newServer.trim().isEmpty ? defaultServer : newServer.trim();
    inrRate = newRate <= 0 ? 100 : newRate;
    api.baseUrl = server;
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString('server', server);
      await p.setDouble('inrRate', inrRate);
    } catch (_) {}
    state = null;
    todayHist = null;
    rangeHist = null;
    notifyListeners();
    start();
  }

  /// drawdown = floating loss vs balance (equity also holds broker credit/bonus)
  double get ddPct {
    final s = state;
    if (s == null) return 0;
    return s.today.ddPct ??
        (s.account.balance > 0 ? (-s.account.profit).clamp(0, double.infinity) / s.account.balance * 100 : 0);
  }

  @override
  void dispose() {
    stop();
    super.dispose();
  }
}
