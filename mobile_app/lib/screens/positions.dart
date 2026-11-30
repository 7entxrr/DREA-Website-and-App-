import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/store.dart';
import '../core/theme.dart';
import '../widgets/common.dart';
import '../widgets/pair_icon.dart';

class PositionsScreen extends StatelessWidget {
  const PositionsScreen({super.key, required this.store});
  final Store store;

  @override
  Widget build(BuildContext context) {
    final s = store.state!;
    final digits = {for (final x in s.symbols) x.symbol: x.digits};
    final rows = [...s.positions]
      ..sort((a, b) => a.symbol != b.symbol ? a.symbol.compareTo(b.symbol) : a.time.compareTo(b.time));
    final total = rows.fold(0.0, (t, p) => t + p.profit + p.swap);
    return ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 120), children: [
      const Text('All positions open right now', style: TextStyle(color: C.muted)),
      const Text('Open positions', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
      const SizedBox(height: 14),
      Row(children: [
        Chip2(label: 'Positions', value: '${rows.length}'),
        const SizedBox(width: 8),
        Chip2(label: 'Lots', value: fmt(rows.fold<double>(0.0, (t, p) => t + p.volume))),
        const SizedBox(width: 8),
        Chip2(label: 'P/L', value: money(total), valueColor: pnlColor(total)),
      ]),
      const SizedBox(height: 14),
      if (rows.isEmpty)
        const Panel(child: Text('No open positions', style: TextStyle(color: C.muted))),
      for (final p in rows) ...[
        Panel(
          padding: const EdgeInsets.all(14),
          child: Row(children: [
            PairIcon(p.symbol, size: 40),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Text(p.symbol, style: const TextStyle(fontWeight: FontWeight.w800)),
                  const SizedBox(width: 6),
                  Tag(p.type.toUpperCase(),
                      bg: (p.type == 'buy' ? C.up : C.down).withValues(alpha: 0.15),
                      fg: p.type == 'buy' ? C.up : C.down),
                  const SizedBox(width: 6),
                  Text(p.comment.replaceFirst('DREA|', ''), style: const TextStyle(color: C.muted, fontSize: 11)),
                ]),
                const SizedBox(height: 2),
                Text(
                  '${fmt(p.volume)} lot · ${fmt(p.open, digits[p.symbol] ?? 2)} → ${fmt(p.current, digits[p.symbol] ?? 2)}'
                  '${p.tp > 0 ? ' · TP ${fmt(p.tp, digits[p.symbol] ?? 2)}' : ''}${p.sl > 0 ? ' · SL ${fmt(p.sl, digits[p.symbol] ?? 2)}' : ''}',
                  style: const TextStyle(color: C.muted, fontSize: 12, fontFeatures: tabular),
                ),
              ]),
            ),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(money(p.profit + p.swap),
                  style: TextStyle(
                      fontWeight: FontWeight.w800, fontFeatures: tabular, color: pnlColor(p.profit + p.swap))),
              const SizedBox(height: 4),
              GestureDetector(
                onTap: () async {
                  final ok = await confirmDanger(
                    context,
                    '#${p.ticket} close?',
                    'REAL account: ${p.symbol} ${p.type.toUpperCase()} ${fmt(p.volume)} lot closes at market price now. This cannot be undone.',
                    'Yes, close',
                  );
                  if (!ok || !context.mounted) return;
                  final r = await store.send({'action': 'close_position', 'ticket': '${p.ticket}'});
                  if (context.mounted) toast(context, r);
                },
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: C.down.withValues(alpha: 0.6)),
                  ),
                  child: const Text('Close', style: TextStyle(color: C.down, fontSize: 12, fontWeight: FontWeight.w700)),
                ),
              ),
            ]),
          ]),
        ),
        const SizedBox(height: 10),
      ],
    ]);
  }
}
