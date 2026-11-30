import 'package:material_ui/material_ui.dart';

import '../core/theme.dart';

const _known = {'XAUUSD': 1, 'USTEC': 2, 'NAS100': 2};
const _slots = [C.pair1, C.pair2, C.pair3, C.pair4];

/// Fixed identity colour per pair (never by rank).
Color pairColor(String symbol) {
  final k = _known[symbol.toUpperCase()];
  if (k != null) return _slots[k - 1];
  var h = 0;
  for (final c in symbol.codeUnits) {
    h = (h * 31 + c) & 0x7fffffff;
  }
  return _slots[h % _slots.length];
}

const _names = {
  'XAUUSD': 'Gold / US Dollar',
  'USTEC': 'Nasdaq 100',
  'NAS100': 'Nasdaq 100',
};
String pairName(String s) => _names[s.toUpperCase()] ?? s;

const _flags = {
  'EUR': '🇪🇺',
  'JPY': '🇯🇵',
  'USD': '🇺🇸',
  'CAD': '🇨🇦',
  'GBP': '🇬🇧',
  'AUD': '🇦🇺',
  'NZD': '🇳🇿',
  'CHF': '🇨🇭',
};

class PairIcon extends StatelessWidget {
  const PairIcon(this.symbol, {super.key, this.size = 36});
  final String symbol;
  final double size;

  @override
  Widget build(BuildContext context) {
    final s = symbol.toUpperCase();
    if (s.startsWith('XAU')) {
      return SizedBox.square(dimension: size, child: CustomPaint(painter: _GoldPainter()));
    }
    if (const {'USTEC', 'NAS100', 'US100', 'NDX'}.contains(s)) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(size * 0.28),
        child: SizedBox.square(dimension: size, child: CustomPaint(painter: _NasdaqPainter())),
      );
    }
    final base = s.length >= 6 ? s.substring(0, 3) : '';
    final quote = s.length >= 6 ? s.substring(3, 6) : '';
    if (_flags[base] != null && _flags[quote] != null) {
      final f = size * 0.68;
      Widget flag(String e) => Container(
            width: f,
            height: f,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: C.panel3,
              shape: BoxShape.circle,
              border: Border.all(color: C.panel, width: 2),
            ),
            child: Text(e, style: TextStyle(fontSize: f * 0.62, height: 1.1)),
          );
      return SizedBox.square(
        dimension: size,
        child: Stack(children: [
          Positioned(left: 0, top: 0, child: flag(_flags[base]!)),
          Positioned(right: 0, bottom: 0, child: flag(_flags[quote]!)),
        ]),
      );
    }
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(size * 0.28),
        gradient: const LinearGradient(colors: [Color(0xFFB49BFF), Color(0xFF4B22C9)]),
      ),
      child: Text(s.substring(0, s.length < 3 ? s.length : 3),
          style: TextStyle(fontSize: size * 0.3, fontWeight: FontWeight.w800, color: Colors.white)),
    );
  }
}

/// amber coin with three gold bars (drawn from a 447×447 design)
class _GoldPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 447;
    canvas.scale(k);
    canvas.drawCircle(const Offset(223.5, 223.5), 223.5, Paint()..color = const Color(0xFFFFB000));
    final w = Paint()..color = Colors.white;
    for (final p in [
      [186.0, 118.0, 263.0, 300.0, 194.0, 147.0],
      [95.0, 223.0, 171.0, 209.0, 299.0, 56.0],
      [277.0, 223.0, 353.0, 390.0, 299.0, 238.0],
    ]) {
      final path = Path()
        ..moveTo(p[0], p[1])
        ..lineTo(p[2], p[1])
        ..lineTo(p[3], p[4])
        ..lineTo(p[5], p[4])
        ..close();
      canvas.drawPath(path, w);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Nasdaq mark (drawn from a 600×600 design)
class _NasdaqPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 600;
    canvas.scale(k);
    canvas.drawRect(const Rect.fromLTWH(0, 0, 600, 600), Paint()..color = const Color(0xFF0090BA));
    final w = Paint()..color = Colors.white;
    final left = Path()
      ..moveTo(216, 213)
      ..lineTo(296, 213)
      ..quadraticBezierTo(300, 214, 299, 217)
      ..lineTo(211, 461)
      ..lineTo(128, 461)
      ..lineTo(206, 223)
      ..quadraticBezierTo(209, 213, 216, 213)
      ..close();
    final right = Path()
      ..moveTo(395, 138)
      ..lineTo(482, 138)
      ..lineTo(403, 376)
      ..quadraticBezierTo(399, 385, 390, 385)
      ..lineTo(303, 385)
      ..close();
    final mid = Path()
      ..moveTo(300, 226)
      ..quadraticBezierTo(307, 219, 314, 226)
      ..lineTo(332, 282)
      ..lineTo(311, 364)
      ..quadraticBezierTo(301, 378, 291, 367)
      ..lineTo(268, 316)
      ..close();
    canvas.drawPath(left, w);
    canvas.drawPath(right, w);
    canvas.drawPath(mid, w);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
