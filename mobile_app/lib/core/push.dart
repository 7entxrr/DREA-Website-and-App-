import 'dart:async';
import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;

import 'theme.dart';

/// Notification settings stored on the VPS (one entry per phone).
class PushPrefs {
  PushPrefs({
    this.critical = true,
    this.tp = true,
    this.money = true,
    this.finish = true,
    this.daily = true,
    this.sl = true,
    this.trail = true,
    this.rec = true,
    this.ddLevels = const [10, 20, 30],
    this.marginLevel = 300,
    this.quietStart = '',
    this.quietEnd = '',
  });
  bool critical, tp, money, finish, daily, sl, trail, rec;
  List<double> ddLevels;
  double marginLevel;
  String quietStart, quietEnd;

  factory PushPrefs.fromJson(Map<String, dynamic> j) => PushPrefs(
        critical: j['critical'] != false,
        tp: j['tp'] != false,
        money: j['money'] != false,
        finish: j['finish'] != false,
        daily: j['daily'] != false,
        sl: j['sl'] != false,
        trail: j['trail'] != false,
        rec: j['rec'] != false,
        ddLevels: [for (final v in (j['ddLevels'] as List? ?? const [10, 20, 30])) (v as num).toDouble()],
        marginLevel: (j['marginLevel'] as num?)?.toDouble() ?? 300,
        quietStart: '${j['quietStart'] ?? ''}',
        quietEnd: '${j['quietEnd'] ?? ''}',
      );
  Map<String, Object> toJson() => {
        'critical': critical,
        'tp': tp,
        'money': money,
        'finish': finish,
        'daily': daily,
        'sl': sl,
        'trail': trail,
        'rec': rec,
        'ddLevels': ddLevels,
        'marginLevel': marginLevel,
        'quietStart': quietStart,
        'quietEnd': quietEnd,
      };
}

final _local = FlutterLocalNotificationsPlugin();

AndroidNotificationChannel _ch(String kind, String name, String desc, Importance imp) => AndroidNotificationChannel(
      'aura2_$kind',
      name,
      description: desc,
      importance: imp,
      playSound: true,
      sound: RawResourceAndroidNotificationSound('snd_$kind'),
      enableVibration: true,
    );

final _channels = [
  _ch('critical', 'Critical alerts', 'Broker disconnects, Algo OFF, EA offline, drawdown and margin', Importance.max),
  _ch('ok', 'Back to normal', 'A critical problem is resolved', Importance.high),
  _ch('trail', 'Trailing lot opened', 'Every trailing (PYR) lot and every new basket SEED', Importance.high),
  _ch('rec', 'Recovery lot opened', 'Every recovery lot', Importance.high),
  _ch('sl', 'Position closed (SL)', 'Every position closed by SL / trailing stop or by hand', Importance.high),
  _ch('tp', 'Basket TP', 'A whole basket closed at take-profit', Importance.high),
  _ch('money', 'Deposits & withdrawals', 'Money in or out of the account', Importance.high),
  _ch('finish', 'Pair finished', 'FINISH mode: the last basket closed', Importance.high),
  _ch('daily', 'Daily report', 'End-of-day summary of P/L, drawdown and pairs', Importance.high),
  _ch('test', 'Test', 'Test notifications', Importance.high),
];

const _oldChannels = ['critical', 'info', 'daily'];

Future<void> _initLocal({DidReceiveNotificationResponseCallback? onTap}) async {
  await _local.initialize(
    settings: const InitializationSettings(android: AndroidInitializationSettings('ic_stat_aura')),
    onDidReceiveNotificationResponse: onTap,
  );
  final android = _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
  for (final id in _oldChannels) {
    await android?.deleteNotificationChannel(channelId: id);
  }
  for (final c in _channels) {
    await android?.createNotificationChannel(c);
  }
}

/// Shows a data-only FCM message as a styled local notification.
Future<void> _show(RemoteMessage m) async {
  final d = m.data;
  final title = d['title'] ?? 'Aura';
  final body = d['body'] ?? '';
  var channel = (d['channel'] ?? d['type'] ?? 'test').toString();
  if (channel == 'info') channel = (d['type'] ?? 'tp').toString(); // older server
  List<String> lines = const [];
  try {
    lines = [for (final l in (jsonDecode(d['lines'] ?? '[]') as List)) '$l'];
  } catch (_) {}
  final style = lines.isNotEmpty
      ? InboxStyleInformation(lines, contentTitle: title, summaryText: channel == 'daily' ? 'Daily report' : null)
      : BigTextStyleInformation(body, contentTitle: title);
  final ch = _channels.firstWhere((c) => c.id == 'aura2_$channel', orElse: () => _channels.last);
  await _local.show(
    id: (d['tag'] ?? d['id'] ?? title).hashCode & 0x7fffffff,
    title: title,
    body: body,
    payload: jsonEncode({'route': d['route'] ?? 'home', 'day': d['day'] ?? ''}),
    notificationDetails: NotificationDetails(
      android: AndroidNotificationDetails(
        ch.id,
        ch.name,
        channelDescription: ch.description,
        importance: ch.importance,
        playSound: true,
        sound: ch.sound,
        priority: channel == 'critical' ? Priority.max : Priority.high,
        styleInformation: style,
        color: channel == 'critical' ? C.down : C.accent,
        icon: 'ic_stat_aura',
        category: channel == 'critical' ? AndroidNotificationCategory.alarm : AndroidNotificationCategory.status,
      ),
    ),
  );
}

/// Runs in a background isolate when the app is closed.
@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage m) async {
  await Firebase.initializeApp();
  await _initLocal();
  await _show(m);
}

/// Where a tapped notification wants to go.
class PushTarget {
  const PushTarget(this.route, this.day);
  final String route, day;
}

class Push {
  Push._();
  static final instance = Push._();

  bool ready = false;
  String? token;
  String? error;
  final taps = StreamController<PushTarget>.broadcast();
  String Function() serverUrl = () => '';

  PushTarget? _decode(String? payload) {
    if (payload == null) return null;
    try {
      final j = jsonDecode(payload) as Map<String, dynamic>;
      return PushTarget('${j['route'] ?? 'home'}', '${j['day'] ?? ''}');
    } catch (_) {
      return null;
    }
  }

  /// Initialise Firebase + channels, ask permission, register this phone with the VPS.
  Future<PushTarget?> init(String Function() server) async {
    serverUrl = server;
    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);
      await _initLocal(onTap: (r) {
        final t = _decode(r.payload);
        if (t != null) taps.add(t);
      });
      await _local
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
          ?.requestNotificationsPermission();
      await FirebaseMessaging.instance.requestPermission();
      FirebaseMessaging.onMessage.listen(_show); // app open: still show it
      // classic FCM registration token: the VPS sends with the HTTP v1 `token` target
      // ignore: deprecated_member_use
      token = await FirebaseMessaging.instance.getToken();
      // ignore: deprecated_member_use
      FirebaseMessaging.instance.onTokenRefresh.listen((t) {
        token = t;
        register();
      });
      ready = token != null;
      await register();
      final launch = await _local.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp == true) return _decode(launch!.notificationResponse?.payload);
    } catch (e) {
      error = 'Notifications not set up: $e';
    }
    return null;
  }

  Uri _u(String q) {
    final b = serverUrl().replaceAll(RegExp(r'/$'), '');
    return Uri.parse('$b/api/push$q');
  }

  Future<String> _post(Map<String, Object> body) async {
    if (token == null) return 'Notifications are not ready on this phone';
    try {
      final r = await http
          .post(_u(''),
              headers: {'x-drea': '1', 'Content-Type': 'application/json'},
              body: jsonEncode({...body, 'token': token!}))
          .timeout(const Duration(seconds: 15));
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      return '${j['msg'] ?? (j['ok'] == true ? 'OK' : 'Failed')}';
    } catch (e) {
      return 'Could not reach the server';
    }
  }

  Future<String> register() => _post({'action': 'register', 'name': 'Aura Android'});
  Future<String> savePrefs(PushPrefs p) => _post({'action': 'prefs', 'prefs': p.toJson()});
  Future<String> test() => _post({'action': 'test'});

  Future<PushPrefs?> loadPrefs() async {
    if (token == null) return null;
    try {
      final r = await http
          .get(_u('?token=${Uri.encodeQueryComponent(token!)}'), headers: {'x-drea': '1'})
          .timeout(const Duration(seconds: 15));
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      if (j['ok'] != true) return null;
      return PushPrefs.fromJson(Map<String, dynamic>.from(j['prefs']));
    } catch (_) {
      return null;
    }
  }
}
