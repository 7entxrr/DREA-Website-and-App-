String _group3(String digits) {
  final b = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) b.write(',');
    b.write(digits[i]);
  }
  return b.toString();
}

/// 1234.5 -> "1,234.50"
String fmt(num? v, [int d = 2]) {
  if (v == null || v.isNaN || v.isInfinite) return '—';
  final neg = v < 0;
  final s = v.abs().toStringAsFixed(d);
  final parts = s.split('.');
  final out = _group3(parts[0]) + (parts.length > 1 ? '.${parts[1]}' : '');
  return neg ? '-$out' : out;
}

/// signed money: "+$12.30", "−$4.10", "$0.00"
String money(num? v, {bool sign = true}) {
  if (v == null || v.isNaN) return '—';
  final s = v > 0 ? (sign ? '+' : '') : v < 0 ? '−' : '';
  return '$s$curSymbol${fmt(v.abs(), 2)}';
}

/// account currency symbol ("$" for USD, "USC " for cent accounts); set on every state update
String curSymbol = r'$';

/// rupee rate for the shown account: a cent account (USC) is 1/100 dollar, so 1 USC = ₹1 at ₹100 per $
double inrFor(double usdRate) => curSymbol.trim().toUpperCase() == 'USC' ? usdRate / 100 : usdRate;

/// plain money without + sign
String usd(num? v) => money(v, sign: false);

/// Indian grouping: 281552 -> "2,81,552"
String inr(num v) {
  final n = v.round().abs().toString();
  String out;
  if (n.length <= 3) {
    out = n;
  } else {
    final last3 = n.substring(n.length - 3);
    var rest = n.substring(0, n.length - 3);
    final b = <String>[];
    while (rest.length > 2) {
      b.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) b.insert(0, rest);
    out = '${b.join(',')},$last3';
  }
  return '${v < 0 ? '−' : ''}₹$out';
}

String two(int v) => v.toString().padLeft(2, '0');

/// broker server epoch (seconds, shown as UTC clock) -> "HH:MM:SS"
String timeServer(int epoch) {
  final d = DateTime.fromMillisecondsSinceEpoch(epoch * 1000, isUtc: true);
  return '${two(d.hour)}:${two(d.minute)}:${two(d.second)}';
}

/// -> "18-11 08:24"
String dateTimeServer(int epoch) {
  final d = DateTime.fromMillisecondsSinceEpoch(epoch * 1000, isUtc: true);
  return '${two(d.day)}-${two(d.month)} ${two(d.hour)}:${two(d.minute)}';
}

/// yyyymmdd -> "18-11-2026"
String keyLabel(int k) {
  final s = k.toString();
  return '${s.substring(6, 8)}-${s.substring(4, 6)}-${s.substring(0, 4)}';
}

/// server day key for an epoch, shifted by n days
String dayKey(int serverEpoch, [int offsetDays = 0]) {
  final d = DateTime.fromMillisecondsSinceEpoch((serverEpoch + offsetDays * 86400) * 1000, isUtc: true);
  return '${d.year}${two(d.month)}${two(d.day)}';
}

String compact(num v) {
  final a = v.abs();
  if (a >= 1000) return '${(v / 1000).toStringAsFixed(a >= 10000 ? 0 : 1)}k';
  if (a >= 100) return v.toStringAsFixed(0);
  if (a >= 10) return v.toStringAsFixed(1).replaceAll(RegExp(r'\.0$'), '');
  final s = v.toStringAsFixed(2).replaceAll(RegExp(r'\.?0+$'), '');
  return s.isEmpty ? '0' : s;
}
