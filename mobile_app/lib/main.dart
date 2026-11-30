import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'dart:async';

import 'core/format.dart';
import 'core/push.dart';
import 'core/store.dart';
import 'core/theme.dart';
import 'screens/analytics.dart';
import 'screens/daily_report.dart';
import 'screens/notifications.dart';
import 'screens/history.dart';
import 'screens/home.dart';
import 'screens/pairs.dart';
import 'screens/positions.dart';
import 'widgets/common.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: C.sidebar,
  ));
  runApp(const DreaApp());
}

class DreaApp extends StatefulWidget {
  const DreaApp({super.key});
  @override
  State<DreaApp> createState() => _DreaAppState();
}

class _DreaAppState extends State<DreaApp> with WidgetsBindingObserver {
  final store = Store();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    store.init();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    // stop polling in the background, resume when the app comes back
    if (s == AppLifecycleState.resumed) {
      store.start();
    } else if (s == AppLifecycleState.paused) {
      store.stop();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    store.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Aura',
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        home: Shell(store: store),
      );
}

class _NavItem {
  const _NavItem(this.label, this.icon);
  final String label;
  final IconData icon;
}

const _nav = [
  _NavItem('Home', Icons.home_rounded),
  _NavItem('History', Icons.history_rounded),
  _NavItem('Pairs', Icons.tune_rounded),
  _NavItem('Analytics', Icons.bar_chart_rounded),
  _NavItem('Positions', Icons.show_chart_rounded),
];

class Shell extends StatefulWidget {
  const Shell({super.key, required this.store});
  final Store store;
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int tab = 0;
  StreamSubscription<PushTarget>? _tapSub;

  @override
  void initState() {
    super.initState();
    _tapSub = Push.instance.taps.stream.listen(_open);
    Push.instance.init(() => widget.store.server).then((t) {
      if (t != null) _open(t);
    });
  }

  @override
  void dispose() {
    _tapSub?.cancel();
    super.dispose();
  }

  /// A tapped notification opens the matching screen.
  void _open(PushTarget t) {
    if (!mounted) return;
    switch (t.route) {
      case 'report':
        final day = int.tryParse(t.day);
        if (day != null) _openReport(day);
      case 'history':
        setState(() => tab = 1);
      case 'pairs':
        setState(() => tab = 2);
      case 'positions':
        setState(() => tab = 4);
      default:
        setState(() => tab = 0);
    }
  }

  void _openReport(int day) => Navigator.of(context)
      .push(MaterialPageRoute(builder: (_) => DailyReportScreen(store: widget.store, day: day)));

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.store,
      builder: (context, _) {
        final store = widget.store;
        final s = store.state;
        return Scaffold(
          extendBody: true,
          body: SafeArea(
            bottom: false,
            child: Column(children: [
              _TopBar(store: store, onSettings: () => _settings(context)),
              Expanded(
                child: s == null
                    ? _Connecting(store: store, onSettings: () => _settings(context))
                    : switch (tab) {
                        0 => HomeScreen(
                            store: store,
                            goTo: (t) => setState(() => tab = t),
                            onReport: (d) => _openReport(d),
                          ),
                        1 => HistoryScreen(store: store),
                        2 => PairsScreen(store: store),
                        3 => AnalyticsScreen(store: store),
                        _ => PositionsScreen(store: store),
                      },
              ),
            ]),
          ),
          bottomNavigationBar: _BottomNav(
            tab: tab,
            positions: s?.positions.where((p) => p.ours).length ?? 0,
            onTap: (i) => setState(() => tab = i),
          ),
        );
      },
    );
  }

  Future<void> _settings(BuildContext context) async {
    final store = widget.store;
    final server = TextEditingController(text: store.server);
    final rate = TextEditingController(text: store.inrRate.toStringAsFixed(store.inrRate % 1 == 0 ? 0 : 2));
    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: C.panel,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (c) => Padding(
        padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.of(c).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Settings', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 12),
          _sheetLink(c, Icons.notifications_active_outlined, 'Notifications', 'Alerts, TP closes, daily report', () {
            Navigator.pop(c);
            Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen()));
          }),
          _sheetLink(c, Icons.summarize_outlined, 'Daily report', 'Today so far, or any earlier day', () {
            Navigator.pop(c);
            _openReport(int.parse(store.todayKey));
          }),
          const SizedBox(height: 12),
          const Text('Server (Tailscale link)', style: TextStyle(color: C.muted, fontSize: 12)),
          TextField(controller: server, keyboardType: TextInputType.url, autocorrect: false),
          const SizedBox(height: 14),
          const Text('1 USD = how many ₹', style: TextStyle(color: C.muted, fontSize: 12)),
          TextField(controller: rate, keyboardType: const TextInputType.numberWithOptions(decimal: true)),
          const SizedBox(height: 20),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              style: FilledButton.styleFrom(
                  backgroundColor: C.accent,
                  foregroundColor: C.accentInk,
                  padding: const EdgeInsets.symmetric(vertical: 14)),
              onPressed: () {
                store.saveSettings(server.text, double.tryParse(rate.text) ?? 100);
                Navigator.pop(c);
              },
              child: const Text('Save', style: TextStyle(fontWeight: FontWeight.w800)),
            ),
          ),
        ]),
      ),
    );
  }
}

Widget _sheetLink(BuildContext c, IconData icon, String title, String sub, VoidCallback onTap) => Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: C.panel2, borderRadius: BorderRadius.circular(14)),
          child: Row(children: [
            Icon(icon, color: C.accent),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
                Text(sub, style: const TextStyle(color: C.muted, fontSize: 12)),
              ]),
            ),
            const Icon(Icons.chevron_right_rounded, color: C.muted),
          ]),
        ),
      ),
    );

class _TopBar extends StatelessWidget {
  const _TopBar({required this.store, required this.onSettings});
  final Store store;
  final VoidCallback onSettings;

  @override
  Widget build(BuildContext context) {
    final s = store.state;
    final ok = store.live && (s?.connected ?? false);
    final ours = s?.positions.where((p) => p.ours).toList() ?? const [];
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
      decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: C.line))),
      child: Row(children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: ok ? C.accent : C.down,
            boxShadow: ok ? [BoxShadow(color: C.accent.withValues(alpha: 0.7), blurRadius: 8)] : null,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: s == null
              ? Text(store.error ?? 'Connecting…',
                  overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.muted, fontSize: 12))
              : Text.rich(
                  TextSpan(children: [
                    TextSpan(
                        text: s.account.type.toUpperCase(),
                        style: TextStyle(
                            color: s.account.type == 'real' ? C.down : C.violet, fontWeight: FontWeight.w800)),
                    TextSpan(text: ' · #${s.account.login} · Algo '),
                    TextSpan(
                        text: s.algo ? 'ON' : 'OFF',
                        style: TextStyle(color: s.algo ? C.accent : C.warn, fontWeight: FontWeight.w800)),
                    if (!store.live) TextSpan(text: ' · stalled ${store.ageSec}s', style: const TextStyle(color: C.warn)),
                  ]),
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: C.muted, fontSize: 12),
                ),
        ),
        OutlinedButton(
          style: OutlinedButton.styleFrom(
            foregroundColor: C.down,
            side: BorderSide(color: C.down.withValues(alpha: 0.6)),
            visualDensity: VisualDensity.compact,
            shape: const StadiumBorder(),
          ),
          onPressed: ours.isEmpty
              ? null
              : () async {
                  final pl = ours.fold(0.0, (t, p) => t + p.profit + p.swap);
                  final ok = await confirmDanger(
                    context,
                    '⚠ Close everything?',
                    'All ${ours.length} DREA positions on the REAL account will close at market price now '
                        '(P/L now ${money(pl)}) and every pair goes to HALT. This cannot be undone.',
                    'Yes, close all',
                  );
                  if (!ok || !context.mounted) return;
                  final r = await store.send({'action': 'close_all'});
                  if (context.mounted) toast(context, r);
                },
          child: const Text('⚠ Close all', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
        ),
        IconButton(onPressed: onSettings, icon: const Icon(Icons.settings_outlined, color: C.muted, size: 20)),
      ]),
    );
  }
}

class _Connecting extends StatelessWidget {
  const _Connecting({required this.store, required this.onSettings});
  final Store store;
  final VoidCallback onSettings;
  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Image.asset('assets/aura_logo.png', width: 220),
            const Text('TRADE CONTROL',
                style: TextStyle(color: C.muted, fontSize: 12, letterSpacing: 4, fontWeight: FontWeight.w700)),
            const SizedBox(height: 36),
            if (store.error == null)
              const CircularProgressIndicator(color: C.accent)
            else
              const Icon(Icons.wifi_off_rounded, color: C.down, size: 40),
            const SizedBox(height: 16),
            Text(store.error ?? 'Connecting to the server…',
                textAlign: TextAlign.center, style: const TextStyle(color: C.muted)),
            const SizedBox(height: 6),
            Text(store.server, style: const TextStyle(color: C.dim, fontSize: 12)),
            const SizedBox(height: 16),
            TextButton(onPressed: onSettings, child: const Text('Change server', style: TextStyle(color: C.accent))),
          ]),
        ),
      );
}

class _BottomNav extends StatelessWidget {
  const _BottomNav({required this.tab, required this.positions, required this.onTap});
  final int tab, positions;
  final void Function(int) onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: C.sidebar.withValues(alpha: 0.97),
        border: const Border(top: BorderSide(color: C.line)),
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 68,
          child: Row(children: [
            for (var i = 0; i < _nav.length; i++)
              Expanded(
                child: i == 2
                    ? GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: () => onTap(i),
                        // the lime button sticks out above the bar; Stack lets it overflow without a layout error
                        child: Stack(clipBehavior: Clip.none, alignment: Alignment.bottomCenter, children: [
                          Positioned(
                            bottom: 24,
                            child: Container(
                              width: 56,
                              height: 56,
                              decoration: BoxDecoration(
                                color: C.accent,
                                shape: BoxShape.circle,
                                border: Border.all(color: C.bg, width: 4),
                                boxShadow: [BoxShadow(color: C.accent.withValues(alpha: 0.3), blurRadius: 18)],
                              ),
                              child: Icon(_nav[i].icon, color: C.accentInk),
                            ),
                          ),
                          Positioned(
                            bottom: 8,
                            child: Text(_nav[i].label,
                                style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: tab == i ? C.ink : C.muted)),
                          ),
                        ]),
                      )
                    : InkWell(
                        onTap: () => onTap(i),
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Badge(
                            isLabelVisible: i == 4 && positions > 0,
                            backgroundColor: C.accent,
                            textColor: C.accentInk,
                            label: Text('$positions'),
                            child: Icon(_nav[i].icon, color: tab == i ? C.accent : C.muted),
                          ),
                          const SizedBox(height: 4),
                          Text(_nav[i].label,
                              style: TextStyle(
                                  fontSize: 11, fontWeight: FontWeight.w700, color: tab == i ? C.ink : C.muted)),
                        ]),
                      ),
              ),
          ]),
        ),
      ),
    );
  }
}
