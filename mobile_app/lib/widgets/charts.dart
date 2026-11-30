import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/theme.dart';

class Pt {
  const Pt(this.x, this.y);
  final double x, y;
}

class BarItem {
  const BarItem(this.label, this.value, {this.color, this.sub});
  final String label;
  final double value;
  final Color? color;
  final String? sub;
}

List<double> niceTicks(double min, double max, [int count = 4]) {
  if (min == max) {
    final p = min.abs() == 0 ? 1.0 : min.abs();
    min -= p;
    max += p;
  }
  final step0 = (max - min) / count;
  final mag = math.pow(10, (math.log(step0) / math.ln10).floor()).toDouble();
  final norm = step0 / mag;
  final step = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
  final lo = (min / step).floor() * step;
  final hi = (max / step).ceil() * step;
  final out = <double>[];
  for (var v = lo; v <= hi + step / 2; v += step) {
    out.add(double.parse(v.toStringAsFixed(10)));
  }
  return out;
}

const _axis = TextStyle(color: C.muted, fontSize: 11);

void _text(Canvas c, String s, Offset at, {TextAlign align = TextAlign.left, TextStyle style = _axis}) {
  final tp = TextPainter(text: TextSpan(text: s, style: style), textDirection: TextDirection.ltr)..layout();
  var dx = at.dx;
  if (align == TextAlign.right) dx -= tp.width;
  if (align == TextAlign.center) dx -= tp.width / 2;
  tp.paint(c, Offset(dx, at.dy - tp.height / 2));
}

Widget _tooltip(String a, String b) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: C.panel3,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: C.line),
      ),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(a, style: const TextStyle(color: C.muted, fontSize: 11)),
        Text(b, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13, fontFeatures: tabular)),
      ]),
    );

/// Line + soft area, one series. Touch/drag shows a crosshair and the value.
class AreaChart extends StatefulWidget {
  const AreaChart({
    super.key,
    required this.data,
    required this.formatY,
    required this.formatX,
    this.height = 200,
    this.color = C.accent,
    this.empty = 'No data',
  });
  final List<Pt> data;
  final String Function(double) formatY, formatX;
  final double height;
  final Color color;
  final String empty;

  @override
  State<AreaChart> createState() => _AreaChartState();
}

class _AreaChartState extends State<AreaChart> {
  int? hover;
  static const pad = EdgeInsets.fromLTRB(40, 10, 10, 24);

  int _nearest(double px, double w) {
    final d = widget.data;
    final x0 = d.first.x, x1 = d.last.x == d.first.x ? d.first.x + 1 : d.last.x;
    var best = 0;
    var bd = double.infinity;
    for (var i = 0; i < d.length; i++) {
      final sx = pad.left + (d[i].x - x0) / (x1 - x0) * (w - pad.horizontal);
      final dd = (sx - px).abs();
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
    return best;
  }

  @override
  Widget build(BuildContext context) {
    if (widget.data.isEmpty) {
      return SizedBox(
          height: widget.height,
          child: Center(child: Text(widget.empty, style: const TextStyle(color: C.muted, fontSize: 13))));
    }
    return LayoutBuilder(builder: (context, c) {
      final w = c.maxWidth;
      final h = hover == null ? null : widget.data[hover!];
      final d = widget.data;
      final x0 = d.first.x, x1 = d.last.x == d.first.x ? d.first.x + 1 : d.last.x;
      final hx = h == null ? 0.0 : pad.left + (h.x - x0) / (x1 - x0) * (w - pad.horizontal);
      return GestureDetector(
        onHorizontalDragUpdate: (e) => setState(() => hover = _nearest(e.localPosition.dx, w)),
        onTapDown: (e) => setState(() => hover = _nearest(e.localPosition.dx, w)),
        onHorizontalDragEnd: (_) => setState(() => hover = null),
        onTapUp: (_) => Future.delayed(const Duration(seconds: 2), () {
          if (mounted) setState(() => hover = null);
        }),
        child: SizedBox(
          height: widget.height,
          child: Stack(clipBehavior: Clip.none, children: [
            Positioned.fill(
              child: CustomPaint(
                painter: _AreaPainter(d, widget.color, widget.formatX, hover, pad),
              ),
            ),
            if (h != null)
              Positioned(
                top: 0,
                left: (hx - 60).clamp(0, w - 120).toDouble(),
                child: _tooltip(widget.formatX(h.x), widget.formatY(h.y)),
              ),
          ]),
        ),
      );
    });
  }
}

class _AreaPainter extends CustomPainter {
  _AreaPainter(this.d, this.color, this.formatX, this.hover, this.pad);
  final List<Pt> d;
  final Color color;
  final String Function(double) formatX;
  final int? hover;
  final EdgeInsets pad;

  @override
  void paint(Canvas canvas, Size size) {
    final ys = d.map((e) => e.y);
    final ticks = niceTicks(math.min(0, ys.reduce(math.min)), math.max(0, ys.reduce(math.max)));
    final y0 = ticks.first, y1 = ticks.last;
    final x0 = d.first.x, x1 = d.last.x == d.first.x ? d.first.x + 1 : d.last.x;
    double sx(double x) => pad.left + (x - x0) / (x1 - x0) * (size.width - pad.horizontal);
    double sy(double y) => pad.top + (1 - (y - y0) / (y1 - y0)) * (size.height - pad.vertical);

    final grid = Paint()
      ..color = C.line
      ..strokeWidth = 1;
    for (final t in ticks) {
      final y = sy(t);
      if (t == 0) {
        canvas.drawLine(Offset(pad.left, y), Offset(size.width - pad.right, y), grid);
      } else {
        for (var x = pad.left; x < size.width - pad.right; x += 6) {
          canvas.drawLine(Offset(x, y), Offset(math.min(x + 2, size.width - pad.right), y), grid);
        }
      }
      _text(canvas, compact(t), Offset(pad.left - 8, y), align: TextAlign.right);
    }
    final xt = size.width < 500 ? [0.0, 0.5, 1.0] : [0.0, 0.25, 0.5, 0.75, 1.0];
    for (var i = 0; i < xt.length; i++) {
      final x = x0 + xt[i] * (x1 - x0);
      _text(canvas, formatX(x), Offset(sx(x), size.height - 8),
          align: i == 0 ? TextAlign.left : i == xt.length - 1 ? TextAlign.right : TextAlign.center);
    }

    final line = Path();
    for (var i = 0; i < d.length; i++) {
      final p = Offset(sx(d[i].x), sy(d[i].y));
      i == 0 ? line.moveTo(p.dx, p.dy) : line.lineTo(p.dx, p.dy);
    }
    final area = Path.from(line)
      ..lineTo(sx(d.last.x), sy(y0))
      ..lineTo(sx(d.first.x), sy(y0))
      ..close();
    canvas.drawPath(
      area,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [color.withValues(alpha: 0.28), color.withValues(alpha: 0)],
        ).createShader(Rect.fromLTWH(0, pad.top, size.width, size.height - pad.vertical)),
    );
    canvas.drawPath(
      line,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeJoin = StrokeJoin.round
        ..strokeCap = StrokeCap.round,
    );
    if (hover != null) {
      final p = d[hover!];
      final hx = sx(p.x);
      final cross = Paint()
        ..color = C.muted
        ..strokeWidth = 1;
      for (var y = pad.top; y < size.height - pad.bottom; y += 6) {
        canvas.drawLine(Offset(hx, y), Offset(hx, y + 3), cross);
      }
      canvas.drawCircle(Offset(hx, sy(p.y)), 6, Paint()..color = C.panel);
      canvas.drawCircle(Offset(hx, sy(p.y)), 4.5, Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(covariant _AreaPainter o) => o.d != d || o.hover != hover || o.color != color;
}

/// Vertical bars from a zero baseline; tap a bar for its value.
class BarChart extends StatefulWidget {
  const BarChart({
    super.key,
    required this.bars,
    required this.formatY,
    this.height = 200,
    this.empty = 'No data',
  });
  final List<BarItem> bars;
  final String Function(double) formatY;
  final double height;
  final String empty;

  @override
  State<BarChart> createState() => _BarChartState();
}

class _BarChartState extends State<BarChart> {
  int? hover;
  static const pad = EdgeInsets.fromLTRB(40, 10, 6, 24);

  @override
  Widget build(BuildContext context) {
    if (widget.bars.isEmpty) {
      return SizedBox(
          height: widget.height,
          child: Center(child: Text(widget.empty, style: const TextStyle(color: C.muted, fontSize: 13))));
    }
    return LayoutBuilder(builder: (context, c) {
      final w = c.maxWidth;
      final slot = (w - pad.horizontal) / widget.bars.length;
      int idx(double px) => ((px - pad.left) / slot).floor().clamp(0, widget.bars.length - 1);
      final b = hover == null ? null : widget.bars[hover!];
      return GestureDetector(
        onTapDown: (e) => setState(() => hover = idx(e.localPosition.dx)),
        onHorizontalDragUpdate: (e) => setState(() => hover = idx(e.localPosition.dx)),
        onHorizontalDragEnd: (_) => setState(() => hover = null),
        onTapUp: (_) => Future.delayed(const Duration(seconds: 2), () {
          if (mounted) setState(() => hover = null);
        }),
        child: SizedBox(
          height: widget.height,
          child: Stack(clipBehavior: Clip.none, children: [
            Positioned.fill(child: CustomPaint(painter: _BarPainter(widget.bars, hover, pad))),
            if (b != null)
              Positioned(
                top: 0,
                left: (pad.left + slot * hover! + slot / 2 - 60).clamp(0, w - 120).toDouble(),
                child: _tooltip(b.sub == null ? b.label : '${b.label} · ${b.sub}', widget.formatY(b.value)),
              ),
          ]),
        ),
      );
    });
  }
}

class _BarPainter extends CustomPainter {
  _BarPainter(this.bars, this.hover, this.pad);
  final List<BarItem> bars;
  final int? hover;
  final EdgeInsets pad;

  @override
  void paint(Canvas canvas, Size size) {
    final vals = bars.map((b) => b.value);
    final ticks = niceTicks(math.min(0, vals.reduce(math.min)), math.max(0, vals.reduce(math.max)));
    final y0 = ticks.first, y1 = ticks.last;
    double sy(double y) => pad.top + (1 - (y - y0) / (y1 - y0)) * (size.height - pad.vertical);
    final grid = Paint()
      ..color = C.line
      ..strokeWidth = 1;
    for (final t in ticks) {
      final y = sy(t);
      canvas.drawLine(Offset(pad.left, y), Offset(size.width - pad.right, y), grid..color = t == 0 ? C.line : C.line.withValues(alpha: 0.5));
      _text(canvas, compact(t), Offset(pad.left - 8, y), align: TextAlign.right);
    }
    final slot = (size.width - pad.horizontal) / bars.length;
    final bw = math.max(4.0, math.min(30.0, slot * 0.56));
    final every = (bars.length / math.max(3, (size.width / 56).floor())).ceil();
    for (var i = 0; i < bars.length; i++) {
      final b = bars[i];
      final cx = pad.left + slot * i + slot / 2;
      // hatched track
      final track = RRect.fromRectAndRadius(
          Rect.fromLTWH(cx - bw / 2, pad.top, bw, size.height - pad.vertical), const Radius.circular(4));
      canvas.drawRRect(track, Paint()..color = Colors.white.withValues(alpha: 0.03));
      if (b.value != 0) {
        final top = sy(math.max(0, b.value));
        final bot = sy(math.min(0, b.value));
        final col = b.color ?? (b.value >= 0 ? C.accent : C.down);
        canvas.drawRRect(
          RRect.fromRectAndRadius(Rect.fromLTWH(cx - bw / 2, top, bw, math.max(2, bot - top)), const Radius.circular(4)),
          Paint()..color = (hover == null || hover == i) ? col : col.withValues(alpha: 0.45),
        );
      }
      if (i % every == 0) _text(canvas, b.label, Offset(cx, size.height - 8), align: TextAlign.center);
    }
  }

  @override
  bool shouldRepaint(covariant _BarPainter o) => o.bars != bars || o.hover != hover;
}

/// Horizontal ranked bars (P/L by pair).
class HBars extends StatelessWidget {
  const HBars({super.key, required this.bars, required this.formatY});
  final List<BarItem> bars;
  final String Function(double) formatY;

  @override
  Widget build(BuildContext context) {
    if (bars.isEmpty) {
      return const Padding(
          padding: EdgeInsets.symmetric(vertical: 24),
          child: Center(child: Text('No data', style: TextStyle(color: C.muted))));
    }
    final mx = bars.map((b) => b.value.abs()).reduce(math.max);
    return Column(children: [
      for (final b in bars)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Column(children: [
            Row(children: [
              Container(
                  width: 10,
                  height: 10,
                  decoration: BoxDecoration(color: b.color, borderRadius: BorderRadius.circular(3))),
              const SizedBox(width: 8),
              Text(b.label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
              if (b.sub != null) ...[
                const SizedBox(width: 6),
                Text(b.sub!, style: const TextStyle(fontSize: 11, color: C.muted)),
              ],
              const Spacer(),
              Text(formatY(b.value),
                  style: TextStyle(
                      fontWeight: FontWeight.w700,
                      fontFeatures: tabular,
                      color: b.value >= 0 ? C.ink : C.down)),
            ]),
            const SizedBox(height: 6),
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Stack(children: [
                Container(height: 7, color: C.panel2),
                FractionallySizedBox(
                  widthFactor: mx == 0 ? 0 : (b.value.abs() / mx).clamp(0, 1).toDouble(),
                  child: Container(height: 7, color: b.value >= 0 ? b.color : C.down),
                ),
              ]),
            ),
          ]),
        ),
    ]);
  }
}

/// Two-part donut (profit vs loss trades).
class Donut extends StatelessWidget {
  const Donut({super.key, required this.a, required this.b, required this.center, required this.centerSub});
  final int a, b;
  final String center, centerSub;

  @override
  Widget build(BuildContext context) {
    return Row(children: [
      SizedBox.square(
        dimension: 128,
        child: Stack(alignment: Alignment.center, children: [
          CustomPaint(size: const Size.square(128), painter: _DonutPainter(a, b)),
          Column(mainAxisSize: MainAxisSize.min, children: [
            Text(center, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, fontFeatures: tabular)),
            Text(centerSub, style: const TextStyle(fontSize: 11, color: C.muted)),
          ]),
        ]),
      ),
      const SizedBox(width: 20),
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _legend(C.accent, 'Profit', a),
        const SizedBox(height: 10),
        _legend(C.down, 'Loss', b),
      ]),
    ]);
  }

  Widget _legend(Color c, String l, int v) => Row(children: [
        Container(width: 10, height: 10, decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(3))),
        const SizedBox(width: 8),
        Text(l, style: const TextStyle(fontSize: 13)),
        const SizedBox(width: 6),
        Text('$v', style: const TextStyle(fontWeight: FontWeight.w800, fontFeatures: tabular)),
      ]);
}

class _DonutPainter extends CustomPainter {
  _DonutPainter(this.a, this.b);
  final int a, b;
  @override
  void paint(Canvas canvas, Size size) {
    final r = Rect.fromCircle(center: size.center(Offset.zero), radius: size.width / 2 - 9);
    final base = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 14;
    canvas.drawArc(r, 0, math.pi * 2, false, base..color = C.panel2);
    final tot = a + b;
    if (tot == 0) return;
    final fa = a / tot * math.pi * 2;
    final gap = (a > 0 && b > 0) ? 0.06 : 0.0;
    canvas.drawArc(r, -math.pi / 2, fa - gap, false, base..color = C.accent);
    if (b > 0) canvas.drawArc(r, -math.pi / 2 + fa, math.pi * 2 - fa - gap, false, base..color = C.down);
  }

  @override
  bool shouldRepaint(covariant _DonutPainter o) => o.a != a || o.b != b;
}

/// Tiny trend line for cards.
class Sparkline extends StatelessWidget {
  const Sparkline(this.data, {super.key, this.color = C.accent, this.height = 34});
  final List<double> data;
  final Color color;
  final double height;
  @override
  Widget build(BuildContext context) =>
      SizedBox(height: height, width: double.infinity, child: CustomPaint(painter: _SparkPainter(data, color)));
}

class _SparkPainter extends CustomPainter {
  _SparkPainter(this.d, this.color);
  final List<double> d;
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    if (d.length < 2) return;
    final mn = d.reduce(math.min), mx = d.reduce(math.max);
    double sy(double v) => mx == mn ? size.height / 2 : 3 + (1 - (v - mn) / (mx - mn)) * (size.height - 6);
    double sx(int i) => i / (d.length - 1) * size.width;
    final line = Path()..moveTo(sx(0), sy(d[0]));
    for (var i = 1; i < d.length; i++) {
      line.lineTo(sx(i), sy(d[i]));
    }
    final area = Path.from(line)
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawPath(
        area,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [color.withValues(alpha: 0.25), color.withValues(alpha: 0)],
          ).createShader(Offset.zero & size));
    canvas.drawPath(
        line,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.8);
  }

  @override
  bool shouldRepaint(covariant _SparkPainter o) => o.d != d || o.color != color;
}
