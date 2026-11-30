import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/format.dart';
import '../core/store.dart';
import '../core/theme.dart';
import '../widgets/charts.dart';
import '../widgets/common.dart';
import 'range_picker.dart';

List<BarItem> _periodBars(HistoryData h, bool multi) {
  if (multi) {
    final byDay = {for (final d in h.days) d.day: d};
    DateTime k2d(int k) => DateTime.utc(k ~/ 10000, (k ~/ 100) % 100, k % 100);
    final out = <BarItem>[];
    for (var t = k2d(h.from); !t.isAfter(k2d(h.to)) && out.length < 400; t = t.add(const Duration(days: 1))) {
      final k = t.year * 10000 + t.month * 100 + t.day;
      final d = byDay[k];
      out.add(BarItem('${two(t.day)}-${two(t.month)}', d?.net ?? 0, sub: '${d?.trades ?? 0} trades'));
    }
    return out;
  }
  final by = <int, (double, int)>{};
  for (final d in h.deals) {
    final hr = DateTime.fromMillisecondsSinceEpoch(d.time * 1000, isUtc: true).hour;
    final r = by[hr] ?? (0.0, 0);
    by[hr] = (r.$1 + d.net, r.$2 + 1);
  }
  if (by.isEmpty) return [];
  final lo = by.keys.reduce((a, b) => a < b ? a : b), hi = by.keys.reduce((a, b) => a > b ? a : b);
  return [
    for (var hr = lo; hr <= hi; hr++)
      BarItem('${two(hr)}:00', by[hr]?.$1 ?? 0, sub: '${by[hr]?.$2 ?? 0} trades'),
  ];
}

class AnalyticsScreen extends StatelessWidget {
  const AnalyticsScreen({super.key, required this.store});
  final Store store;

  @override
  Widget build(BuildContext context) {
    final h = store.rangeHist;
    final multi = store.multiDay;
    final st = h == null ? null : Stats(h);
    String fx(double x) =>
        multi ? dateTimeServer(x.toInt()).substring(0, 5) : timeServer(x.toInt()).substring(0, 5);

    return RefreshIndicator(
      color: C.accent,
      onRefresh: store.loadRange,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 120), children: [
        const Text('Performance, charts and ratios', style: TextStyle(color: C.muted)),
        const Text('Analytics', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
        const SizedBox(height: 14),
        RangePills(store: store),
        const SizedBox(height: 16),
        if (store.rangeErr != null && h == null)
          Panel(child: Text(store.rangeErr!, style: const TextStyle(color: C.down))),
        if (h == null && store.rangeErr == null)
          const Padding(
              padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator(color: C.accent))),
        if (h != null && st != null) ...[
          const Text('Realized P/L', style: TextStyle(color: C.muted)),
          Text(money(h.realized),
              style: TextStyle(
                  fontSize: 40,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -1,
                  fontFeatures: tabular,
                  color: h.realized >= 0 ? C.ink : C.down)),
          const SizedBox(height: 12),
          Panel(
            padding: const EdgeInsets.fromLTRB(10, 16, 14, 10),
            child: AreaChart(
              data: st.curve,
              height: 210,
              formatY: money,
              formatX: fx,
              empty: 'No closed trades in this period',
            ),
          ),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: _kpi(Icons.account_balance_wallet_outlined, C.accent, h.endBalance == null ? '—' : usd(h.endBalance), 'Balance')),
            const SizedBox(width: 12),
            Expanded(child: _kpi(Icons.trending_down_rounded, C.lavender, h.maxDDPct == null ? '—' : '${fmt(h.maxDDPct)}%', 'Max DD')),
          ]),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(22),
              gradient: const LinearGradient(colors: [Color(0xFFC9C3FF), Color(0xFFA59CF5)]),
            ),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(
                    '${st.winRate == null ? '—' : '${fmt(st.winRate, 1)}%'} win rate',
                    style: const TextStyle(
                        color: C.accentInk, fontSize: 22, fontWeight: FontWeight.w800, fontFeatures: tabular),
                  ),
                  Text(
                    'Profit factor ${st.profitFactor == null ? '—' : fmt(st.profitFactor)} · ${h.trades} trades',
                    style: TextStyle(color: C.accentInk.withValues(alpha: 0.7), fontSize: 12),
                  ),
                ]),
              ),
              const Icon(Icons.insights_rounded, color: C.accentInk),
            ]),
          ),
          const SizedBox(height: 12),
          Panel(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const SectionTitle('Profit vs loss trades'),
              const SizedBox(height: 14),
              Donut(
                  a: st.wins,
                  b: st.losses,
                  center: st.winRate == null ? '—' : '${fmt(st.winRate, 0)}%',
                  centerSub: 'win rate'),
              const SizedBox(height: 14),
              Row(children: [
                Expanded(child: _small('Avg profit', st.avgWin == null ? '—' : money(st.avgWin), C.accent)),
                const SizedBox(width: 10),
                Expanded(child: _small('Avg loss', st.avgLoss == null ? '—' : money(st.avgLoss), C.down)),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: _small('Best trade', st.best == null ? '—' : money(st.best), C.ink)),
                const SizedBox(width: 10),
                Expanded(child: _small('Worst trade', st.worst == null ? '—' : money(st.worst), C.ink)),
              ]),
            ]),
          ),
          const SizedBox(height: 12),
          Panel(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SectionTitle(multi ? 'Daily P/L' : 'Hourly P/L'),
              const SizedBox(height: 12),
              BarChart(bars: _periodBars(h, multi), formatY: money, empty: 'No closed trades in this period'),
            ]),
          ),
          const SizedBox(height: 12),
          Panel(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const SectionTitle('Pair-wise P/L', sub: 'Which pair is earning what'),
              const SizedBox(height: 14),
              HBars(bars: st.pairBars, formatY: money),
            ]),
          ),
        ],
      ]),
    );
  }

  Widget _kpi(IconData icon, Color c, String v, String l) => Panel(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(color: c, shape: BoxShape.circle),
            child: Icon(icon, size: 18, color: C.accentInk),
          ),
          const SizedBox(height: 14),
          Text(v, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, fontFeatures: tabular)),
          Text(l, style: const TextStyle(color: C.muted, fontSize: 12)),
        ]),
      );

  Widget _small(String l, String v, Color c) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: C.panel2, borderRadius: BorderRadius.circular(14)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(l, style: const TextStyle(color: C.muted, fontSize: 11)),
          Text(v, style: TextStyle(color: c, fontWeight: FontWeight.w700, fontFeatures: tabular)),
        ]),
      );
}
