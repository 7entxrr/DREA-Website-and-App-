import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/format.dart';
import '../core/theme.dart';
import 'charts.dart';
import 'pair_icon.dart';

class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(18), this.glow = false});
  final Widget child;
  final EdgeInsets padding;
  final bool glow;
  @override
  Widget build(BuildContext context) => Container(
        padding: padding,
        decoration: BoxDecoration(
          color: C.panel,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: C.line),
          gradient: glow
              ? RadialGradient(
                  center: const Alignment(1, -1),
                  radius: 0.9,
                  colors: [C.accent.withValues(alpha: 0.05), C.panel],
                )
              : null,
        ),
        child: child,
      );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.title, {super.key, this.sub, this.trailing});
  final String title;
  final String? sub;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (sub != null) Text(sub!, style: const TextStyle(color: C.muted, fontSize: 12)),
            Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
          ]),
        ),
        ?trailing,
      ]);
}

Color pnlColor(double v) => v > 0 ? C.up : v < 0 ? C.down : C.muted;

class Chip2 extends StatelessWidget {
  const Chip2({super.key, required this.label, required this.value, this.valueColor = C.ink});
  final String label, value;
  final Color valueColor;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        decoration: BoxDecoration(
          color: C.panel,
          borderRadius: BorderRadius.circular(40),
          border: Border.all(color: C.line),
        ),
        child: Text.rich(TextSpan(children: [
          TextSpan(text: '$label ', style: const TextStyle(color: C.muted, fontSize: 12)),
          TextSpan(
              text: value,
              style: TextStyle(color: valueColor, fontSize: 12, fontWeight: FontWeight.w700, fontFeatures: tabular)),
        ])),
      );
}

class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.bg = C.panel3, this.fg = C.ink});
  final String text;
  final Color bg, fg;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(20)),
        child: Text(text, style: TextStyle(color: fg, fontSize: 10, fontWeight: FontWeight.w800)),
      );
}

/// One closed trade row (icon, pair, side · lot · time, net).
class DealTile extends StatelessWidget {
  const DealTile(this.d, {super.key, this.withDate = false});
  final Deal d;
  final bool withDate;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        child: Row(children: [
          PairIcon(d.symbol, size: 40),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(d.symbol, style: const TextStyle(fontWeight: FontWeight.w700)),
              Text(
                '${d.side.toUpperCase()} · ${fmt(d.volume)} lot · ${withDate ? dateTimeServer(d.time) : timeServer(d.time)}',
                style: const TextStyle(color: C.muted, fontSize: 12),
              ),
            ]),
          ),
          Text(money(d.net),
              style: TextStyle(
                  fontWeight: FontWeight.w800, fontFeatures: tabular, color: d.net >= 0 ? C.accent : C.down)),
        ]),
      );
}

/// $2,818 with the cents smaller.
class BigMoney extends StatelessWidget {
  const BigMoney(this.v, {super.key, this.size = 44});
  final double v;
  final double size;
  @override
  Widget build(BuildContext context) {
    final parts = usd(v).split('.');
    return Text.rich(TextSpan(children: [
      TextSpan(
          text: parts[0],
          style: TextStyle(fontSize: size, fontWeight: FontWeight.w800, letterSpacing: -1, fontFeatures: tabular)),
      TextSpan(
          text: '.${parts.length > 1 ? parts[1] : '00'}',
          style: TextStyle(fontSize: size * 0.5, fontWeight: FontWeight.w700, color: C.muted, fontFeatures: tabular)),
    ]));
  }
}

class InrPill extends StatelessWidget {
  const InrPill(this.usdValue, this.rate, {super.key});
  final double usdValue, rate;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
        decoration: BoxDecoration(
          color: C.accent.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: C.accent.withValues(alpha: 0.3)),
        ),
        child: Text(inr(usdValue * inrFor(rate)),
            style: const TextStyle(color: C.accent, fontWeight: FontWeight.w700, fontSize: 14, fontFeatures: tabular)),
      );
}

/// Red "are you sure?" dialog for anything that closes real trades.
Future<bool> confirmDanger(BuildContext context, String title, String body, String confirm) async {
  final r = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      backgroundColor: C.panel,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: const BorderSide(color: C.down)),
      title: Text(title, style: const TextStyle(color: C.down, fontWeight: FontWeight.w800)),
      content: Text(body, style: const TextStyle(color: C.muted)),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel', style: TextStyle(color: C.ink))),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: C.down, foregroundColor: Colors.white),
          onPressed: () => Navigator.pop(c, true),
          child: Text(confirm),
        ),
      ],
    ),
  );
  return r == true;
}

void toast(BuildContext context, CmdResult r) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(
    backgroundColor: r.ok ? const Color(0xFF0F2418) : const Color(0xFF2A1214),
    content: Text('${r.ok ? '✓' : '✕'} ${r.msg}', style: TextStyle(color: r.ok ? C.up : C.down)),
    duration: Duration(seconds: r.ok ? 3 : 7),
  ));
}

/// numbers derived from history (same as the website's analyze()).
class Stats {
  Stats(HistoryData h) {
    final asc = [...h.deals]..sort((a, b) => a.time != b.time ? a.time.compareTo(b.time) : a.deal.compareTo(b.deal));
    var run = 0.0;
    curve = [for (final d in asc) Pt(d.time.toDouble(), run += d.net)];
    if (curve.isNotEmpty) curve.insert(0, Pt(curve.first.x - 60, 0));
    final w = asc.where((d) => d.net >= 0).toList();
    final l = asc.where((d) => d.net < 0).toList();
    wins = w.length;
    losses = l.length;
    final gw = w.fold(0.0, (t, d) => t + d.net);
    final gl = -l.fold(0.0, (t, d) => t + d.net);
    winRate = asc.isEmpty ? null : wins / asc.length * 100;
    avgWin = w.isEmpty ? null : gw / w.length;
    avgLoss = l.isEmpty ? null : -gl / l.length;
    profitFactor = gl > 0 ? gw / gl : null;
    best = asc.isEmpty ? null : asc.map((d) => d.net).reduce((a, b) => a > b ? a : b);
    worst = asc.isEmpty ? null : asc.map((d) => d.net).reduce((a, b) => a < b ? a : b);
    final bs = [...h.bySymbol]..sort((a, b) => b.net.compareTo(a.net));
    pairBars = [for (final s in bs) BarItem(s.symbol, s.net, color: pairColor(s.symbol), sub: '${s.trades} trades')];
  }
  late final List<Pt> curve;
  late final int wins, losses;
  late final double? winRate, avgWin, avgLoss, profitFactor, best, worst;
  late final List<BarItem> pairBars;
}

/// Drawdown card: current DD big, today's / all-time max, and a 0–20% bar
/// (lime = now, violet = today's max).
class DrawdownCard extends StatelessWidget {
  const DrawdownCard({super.key, required this.dd, required this.maxToday, required this.maxAll});
  final double dd, maxToday, maxAll;

  @override
  Widget build(BuildContext context) {
    double frac(double v) => (v / 20).clamp(0, 1).toDouble();
    return Panel(
      glow: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Drawdown', style: TextStyle(color: C.muted, fontSize: 14)),
        const SizedBox(height: 4),
        Text('${fmt(dd)}%',
            style: TextStyle(
                fontSize: 30,
                fontWeight: FontWeight.w800,
                fontFeatures: tabular,
                color: dd >= 10 ? C.warn : C.ink)),
        const SizedBox(height: 10),
        Row(children: [
          Text.rich(TextSpan(children: [
            const TextSpan(text: 'Max today ', style: TextStyle(color: C.muted, fontSize: 12)),
            TextSpan(
                text: '${fmt(maxToday)}%',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, fontFeatures: tabular)),
          ])),
          const Spacer(),
          Text.rich(TextSpan(children: [
            const TextSpan(text: 'All-time ', style: TextStyle(color: C.muted, fontSize: 12)),
            TextSpan(
                text: '${fmt(maxAll)}%',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, fontFeatures: tabular)),
          ])),
        ]),
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: SizedBox(
            height: 9,
            child: Stack(children: [
              Positioned.fill(child: CustomPaint(painter: _HatchPainter())),
              FractionallySizedBox(
                widthFactor: frac(maxToday),
                child: Container(
                    decoration: BoxDecoration(
                        color: C.violet.withValues(alpha: 0.75), borderRadius: BorderRadius.circular(8))),
              ),
              FractionallySizedBox(
                widthFactor: frac(dd),
                child: Container(decoration: BoxDecoration(color: C.accent, borderRadius: BorderRadius.circular(8))),
              ),
            ]),
          ),
        ),
        const SizedBox(height: 6),
        const Row(children: [
          Text('0%', style: TextStyle(color: C.dim, fontSize: 10)),
          Spacer(),
          Text('10%', style: TextStyle(color: C.dim, fontSize: 10)),
          Spacer(),
          Text('20%', style: TextStyle(color: C.dim, fontSize: 10)),
        ]),
      ]),
    );
  }
}

class _HatchPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = C.panel2);
    final p = Paint()
      ..color = Colors.white.withValues(alpha: 0.08)
      ..strokeWidth = 1;
    for (var x = -size.height; x < size.width; x += 6) {
      canvas.drawLine(Offset(x, size.height), Offset(x + size.height, 0), p);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
