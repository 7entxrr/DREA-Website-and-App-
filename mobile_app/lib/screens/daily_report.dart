import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/format.dart';
import '../core/store.dart';
import '../core/theme.dart';
import '../widgets/charts.dart';
import '../widgets/common.dart';
import '../widgets/pair_icon.dart';

String _pretty(int k) {
  final d = DateTime.utc(k ~/ 10000, (k ~/ 100) % 100, k % 100);
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return '${wd[d.weekday - 1]}, ${d.day} ${mo[d.month - 1]} ${d.year}';
}

int _shift(int k, int days) {
  final d = DateTime.utc(k ~/ 10000, (k ~/ 100) % 100, k % 100).add(Duration(days: days));
  return d.year * 10000 + d.month * 100 + d.day;
}

/// Groww-style end-of-day statement for one server day.
class DailyReportScreen extends StatefulWidget {
  const DailyReportScreen({super.key, required this.store, required this.day});
  final Store store;
  final int day;
  @override
  State<DailyReportScreen> createState() => _DailyReportScreenState();
}

class _DailyReportScreenState extends State<DailyReportScreen> {
  late int day = widget.day;
  HistoryData? h;
  String? err;
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      err = null;
    });
    final r = await widget.store.api.history('$day', '$day');
    if (!mounted) return;
    setState(() {
      loading = false;
      h = r.data;
      err = r.error;
    });
  }

  void _go(int delta) {
    final next = _shift(day, delta);
    if (next > int.parse(widget.store.todayKey)) return;
    setState(() => day = next);
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final isToday = '$day' == widget.store.todayKey;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: C.bg,
        surfaceTintColor: Colors.transparent,
        title: const Text('Daily report', style: TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: RefreshIndicator(
        color: C.accent,
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 40), children: [
          // day switcher
          Container(
            decoration: BoxDecoration(color: C.panel, borderRadius: BorderRadius.circular(16), border: Border.all(color: C.line)),
            child: Row(children: [
              IconButton(onPressed: () => _go(-1), icon: const Icon(Icons.chevron_left_rounded)),
              Expanded(
                child: Column(children: [
                  Text(_pretty(day), style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(isToday ? 'Today so far · server time' : 'Server day', style: const TextStyle(color: C.muted, fontSize: 11)),
                ]),
              ),
              IconButton(
                  onPressed: isToday ? null : () => _go(1),
                  icon: Icon(Icons.chevron_right_rounded, color: isToday ? C.dim : C.ink)),
            ]),
          ),
          const SizedBox(height: 18),
          if (loading && h == null)
            const Padding(padding: EdgeInsets.all(60), child: Center(child: CircularProgressIndicator(color: C.accent))),
          if (err != null && h == null) Panel(child: Text(err!, style: const TextStyle(color: C.down))),
          if (h != null) ..._report(h!),
        ]),
      ),
    );
  }

  List<Widget> _report(HistoryData h) {
    final st = Stats(h);
    final base = (h.startBalance ?? 0) + ((h.deposits ?? 0) > 0 ? h.deposits! : 0);
    final ret = base > 0 ? h.realized / base * 100 : null;
    final up = h.realized >= 0;
    final pnlColor = up ? C.up : C.down;
    final pairs = [...h.bySymbol]..sort((a, b) => b.net.compareTo(a.net));
    final maxAbs = pairs.isEmpty ? 1.0 : pairs.map((p) => p.net.abs()).reduce((a, b) => a > b ? a : b);
    final hours = <int, double>{};
    for (final d in h.deals) {
      final hr = DateTime.fromMillisecondsSinceEpoch(d.time * 1000, isUtc: true).hour;
      hours[hr] = (hours[hr] ?? 0) + d.net;
    }
    final hourBars = hours.isEmpty
        ? <BarItem>[]
        : [
            for (var hr = hours.keys.reduce((a, b) => a < b ? a : b); hr <= hours.keys.reduce((a, b) => a > b ? a : b); hr++)
              BarItem('${two(hr)}h', hours[hr] ?? 0),
          ];

    return [
      // hero
      Container(
        padding: const EdgeInsets.all(22),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(26),
          border: Border.all(color: C.line),
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [pnlColor.withValues(alpha: 0.16), C.panel],
          ),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text("Day's P&L", style: TextStyle(color: C.muted)),
          const SizedBox(height: 4),
          Text(money(h.realized),
              style: TextStyle(fontSize: 42, fontWeight: FontWeight.w800, letterSpacing: -1, color: pnlColor, fontFeatures: tabular)),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, children: [
            if (ret != null)
              Tag('${up ? '▲' : '▼'} ${fmt(ret.abs())}% return',
                  bg: pnlColor.withValues(alpha: 0.15), fg: pnlColor),
            Tag(inr(h.realized * inrFor(widget.store.inrRate)), bg: C.accent.withValues(alpha: 0.12), fg: C.accent),
            Tag('${h.trades} trades', bg: C.panel3, fg: C.ink),
          ]),
          const Divider(height: 30),
          Row(children: [
            Expanded(child: _kv('Opening balance', h.startBalance == null ? '—' : usd(h.startBalance))),
            const Icon(Icons.arrow_forward_rounded, color: C.dim, size: 18),
            const SizedBox(width: 12),
            Expanded(child: _kv('Closing balance', h.endBalance == null ? '—' : usd(h.endBalance), end: true)),
          ]),
          if ((h.deposits ?? 0) != 0) ...[
            const SizedBox(height: 12),
            _kv(h.deposits! > 0 ? 'Deposits' : 'Withdrawals', money(h.deposits)),
          ],
        ]),
      ),
      const SizedBox(height: 14),
      // stats grid
      GridView.count(
        crossAxisCount: 3,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        childAspectRatio: 1.15,
        children: [
          _stat('Win rate', st.winRate == null ? '—' : '${fmt(st.winRate, 0)}%', '${st.wins} W · ${st.losses} L'),
          _stat('Profit factor', st.profitFactor == null ? '—' : fmt(st.profitFactor), 'gross win / loss'),
          _stat('Max DD', h.maxDDPct == null ? '—' : '${fmt(h.maxDDPct)}%', h.maxDDUsd == null ? 'no record' : money(-h.maxDDUsd!),
              color: (h.maxDDPct ?? 0) >= 20 ? C.down : (h.maxDDPct ?? 0) >= 10 ? C.warn : C.ink),
          _stat('Avg win', st.avgWin == null ? '—' : money(st.avgWin), 'per trade', color: C.up),
          _stat('Avg loss', st.avgLoss == null ? '—' : money(st.avgLoss), 'per trade', color: C.down),
          _stat('Best trade', st.best == null ? '—' : money(st.best), st.worst == null ? '' : 'worst ${money(st.worst)}'),
        ],
      ),
      const SizedBox(height: 14),
      // pairs
      Panel(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const SectionTitle('Pairs', sub: 'P&L by pair for the day'),
          const SizedBox(height: 12),
          if (pairs.isEmpty) const Text('No trades', style: TextStyle(color: C.muted)),
          for (final p in pairs)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(children: [
                PairIcon(p.symbol, size: 38),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Text(p.symbol, style: const TextStyle(fontWeight: FontWeight.w700)),
                      const Spacer(),
                      Text(money(p.net),
                          style: TextStyle(fontWeight: FontWeight.w800, fontFeatures: tabular, color: p.net >= 0 ? C.up : C.down)),
                    ]),
                    const SizedBox(height: 5),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: Stack(children: [
                        Container(height: 6, color: C.panel2),
                        FractionallySizedBox(
                          widthFactor: maxAbs == 0 ? 0 : (p.net.abs() / maxAbs).clamp(0, 1).toDouble(),
                          child: Container(height: 6, color: p.net >= 0 ? pairColor(p.symbol) : C.down),
                        ),
                      ]),
                    ),
                    const SizedBox(height: 3),
                    Text('${p.trades} trades · ${fmt(p.lots)} lot', style: const TextStyle(color: C.muted, fontSize: 11)),
                  ]),
                ),
              ]),
            ),
        ]),
      ),
      const SizedBox(height: 14),
      Panel(
        glow: true,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const SectionTitle('How the day went', sub: 'Running total of closed trades'),
          const SizedBox(height: 12),
          AreaChart(
            data: st.curve,
            height: 190,
            color: up ? C.accent : C.down,
            formatY: money,
            formatX: (x) => timeServer(x.toInt()).substring(0, 5),
            empty: 'No closed trades',
          ),
        ]),
      ),
      const SizedBox(height: 14),
      Panel(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const SectionTitle('Hourly P&L', sub: 'Server time'),
          const SizedBox(height: 12),
          BarChart(bars: hourBars, formatY: money, empty: 'No closed trades'),
        ]),
      ),
    ];
  }

  Widget _kv(String k, String v, {bool end = false}) => Column(
        crossAxisAlignment: end ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          Text(k, style: const TextStyle(color: C.muted, fontSize: 12)),
          Text(v, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17, fontFeatures: tabular)),
        ],
      );

  Widget _stat(String l, String v, String sub, {Color color = C.ink}) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: C.panel, borderRadius: BorderRadius.circular(18), border: Border.all(color: C.line)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Text(l, style: const TextStyle(color: C.muted, fontSize: 11)),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(v, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: color, fontFeatures: tabular)),
          ),
          Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.dim, fontSize: 10)),
        ]),
      );
}
