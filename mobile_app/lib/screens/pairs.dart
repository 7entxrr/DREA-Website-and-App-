import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/format.dart';
import '../core/store.dart';
import '../core/theme.dart';
import '../widgets/common.dart';
import '../widgets/pair_icon.dart';
import '../core/prop.dart';

const _modes = [
  (0, 'RUN', 'Runs normally'),
  (1, 'FINISH', 'Finishes the current basket, no new SEED'),
  (2, 'HALT', 'No new orders (TP/trailing keep working)'),
];

class PairsScreen extends StatelessWidget {
  const PairsScreen({super.key, required this.store});
  final Store store;

  @override
  Widget build(BuildContext context) {
    final s = store.state!;
    return ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 120), children: [
      const Text('Mode, direction and basket', style: TextStyle(color: C.muted)),
      const Text('Pairs & controls', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
      const SizedBox(height: 14),
      if (s.symbols.isEmpty)
        const Panel(child: Text('No EA is running.', style: TextStyle(color: C.muted))),
      for (final x in s.symbols) ...[
        _PairCard(x: x, store: store),
        const SizedBox(height: 14),
      ],
      const Text('Change EA settings (lot, distance, multiplier) from the Pairs tab on the website.',
          style: TextStyle(color: C.dim, fontSize: 12)),
    ]);
  }
}

class _PairCard extends StatelessWidget {
  const _PairCard({required this.x, required this.store});
  final Sym x;
  final Store store;

  Future<void> _send(BuildContext context, Map<String, Object> body) async {
    final r = await store.send(body);
    if (context.mounted) toast(context, r);
  }

  @override
  Widget build(BuildContext context) {
    final d = x.digits;
    final sig = x.sig == 1 ? 'BUY' : x.sig == -1 ? 'SELL' : 'WAIT';
    final flat = x.dir < 0;
    final md = x.manualDir;
    final mdSide = md % 10;
    // prop account: EA is manual-only, so there is no AUTO - just BUY or SELL
    final manualOnly = propAccounts[store.state?.account.login ?? 0]?.manualOnly ?? false;
    return Panel(
      glow: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          PairIcon(x.symbol, size: 42),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(x.symbol, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              Text(pairName(x.symbol), style: const TextStyle(color: C.muted, fontSize: 12)),
            ]),
          ),
          Tag(x.online ? 'EA live' : 'EA offline',
              bg: (x.online ? C.up : C.down).withValues(alpha: 0.15), fg: x.online ? C.up : C.down),
        ]),
        const SizedBox(height: 10),
        Wrap(spacing: 6, runSpacing: 6, children: [
          if (!manualOnly) Tag('Signal $sig',
              bg: (x.sig == 1 ? C.up : x.sig == -1 ? C.down : C.muted).withValues(alpha: 0.15),
              fg: x.sig == 1 ? C.up : x.sig == -1 ? C.down : C.muted),
          if (!x.safe) Tag('SAFETY STOP', bg: C.down.withValues(alpha: 0.15), fg: C.down),
          if (x.mixed) Tag('Mixed', bg: C.warn.withValues(alpha: 0.15), fg: C.warn),
          if (x.dayStop) Tag('Day stop', bg: C.warn.withValues(alpha: 0.15), fg: C.warn),
        ]),
        const SizedBox(height: 10),
        Text.rich(TextSpan(children: [
          TextSpan(text: fmt(x.bid, d), style: const TextStyle(color: C.down)),
          const TextSpan(text: ' / ', style: TextStyle(color: C.muted)),
          TextSpan(text: fmt(x.ask, d), style: const TextStyle(color: C.up)),
          TextSpan(
              text: '   spread ${fmt((x.ask - x.bid) * _pow10(d), 0)} pts',
              style: const TextStyle(color: C.muted, fontSize: 12)),
        ]), style: const TextStyle(fontFeatures: tabular)),
        const SizedBox(height: 14),
        const Text('MODE', style: TextStyle(color: C.muted, fontSize: 11, letterSpacing: 1)),
        const SizedBox(height: 6),
        _Segmented(
          items: [for (final m in _modes) m.$2],
          selected: x.modeWanted,
          colors: const [C.up, C.warn, C.down],
          onTap: (i) => _send(context, {'action': 'mode', 'symbol': x.symbol, 'value': '$i'}),
        ),
        const SizedBox(height: 4),
        Text(_modes[x.modeWanted.clamp(0, 2)].$3 + (x.modeWanted != x.mode ? ' · applying on EA…' : ''),
            style: const TextStyle(color: C.muted, fontSize: 12)),
        const SizedBox(height: 14),
        if (x.lock != null) ...[
          const Text('SIDE LOCK', style: TextStyle(color: C.muted, fontSize: 11, letterSpacing: 1)),
          const SizedBox(height: 6),
          _Segmented(
            items: const ['AUTO', 'ONLY BUY', 'ONLY SELL'],
            selected: x.lock!,
            colors: const [C.accent, C.up, C.down],
            onTap: (i) async {
              if (i == x.lock) return;
              if (i != 0) {
                final ok = await confirmDanger(
                  context,
                  'Lock ${x.symbol} to ${i == 1 ? 'BUY' : 'SELL'}?',
                  'Every new basket opens ${i == 1 ? 'BUY' : 'SELL'}, whatever the signal, and it stays like this after TP until you press AUTO.'
                      '${flat && x.mode == 0 ? ' The pair is flat and in RUN, so a ${i == 1 ? 'BUY' : 'SELL'} SEED opens right away.' : ' The running basket is not flipped.'}',
                  'Yes, only ${i == 1 ? 'BUY' : 'SELL'}',
                );
                if (!ok || !context.mounted) return;
              }
              await _send(context, {'action': 'lock', 'symbol': x.symbol, 'value': '$i'});
            },
          ),
          const SizedBox(height: 4),
          Text(x.lock == 0 ? 'AUTO: the signal picks BUY or SELL for every basket' : 'Every basket ${x.lock == 1 ? 'BUY' : 'SELL'} until you press AUTO',
              style: const TextStyle(color: C.muted, fontSize: 12)),
          const SizedBox(height: 14),
        ],
        Text(manualOnly ? 'DIRECTION' : 'NEXT BASKET',
            style: const TextStyle(color: C.muted, fontSize: 11, letterSpacing: 1)),
        const SizedBox(height: 6),
        _Segmented(
          items: manualOnly ? const ['BUY', 'SELL'] : const ['AUTO', 'BUY', 'SELL'],
          selected: md >= 11 ? -1 : (manualOnly ? mdSide - 1 : mdSide),
          colors: manualOnly ? const [C.up, C.down] : const [C.accent, C.up, C.down],
          onTap: (tap) async {
            final i = manualOnly ? tap + 1 : tap;
            if (i != 0) {
              final ok = await confirmDanger(
                context,
                'Next basket ${i == 1 ? 'BUY' : 'SELL'}?',
                manualOnly
                    ? (flat
                        ? '${x.symbol}: a ${i == 1 ? 'BUY' : 'SELL'} basket opens now (if mode is RUN). When its TP is hit the EA stops and waits for your next BUY/SELL.'
                        : 'After the running basket hits TP, a ${i == 1 ? 'BUY' : 'SELL'} basket opens.')
                    : 'The next ${x.symbol} basket opens as ${i == 1 ? 'BUY' : 'SELL'} instead of following the EA analysis. The running basket is not affected.',
                'Yes, ${i == 1 ? 'BUY' : 'SELL'}',
              );
              if (!ok || !context.mounted) return;
            }
            await _send(context, {'action': 'dir', 'symbol': x.symbol, 'value': '$i'});
          },
        ),
        if (md >= 11)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text('Manual ${mdSide == 1 ? 'BUY' : 'SELL'} basket is running',
                style: const TextStyle(color: C.warn, fontSize: 12)),
          ),
        const SizedBox(height: 16),
        Row(children: [
          _kv('Basket', flat ? 'FLAT' : x.dir == 0 ? 'BUY basket' : 'SELL basket',
              flat ? C.muted : x.dir == 0 ? C.up : C.down, '${x.pos} pos · ${fmt(x.lots)} lot'),
          _kv('Floating', money(x.floating), pnlColor(x.floating), 'REC ${x.nrec} · PYR ${x.npyr}'),
        ]),
        const SizedBox(height: 10),
        Row(children: [
          _kv('Basket TP', x.tp > 0 ? fmt(x.tp, d) : '—', C.ink, x.be > 0 ? 'BE ${fmt(x.be, d)}' : 'BE —'),
          _kv('Next levels', x.nextRec > 0 ? 'REC ${fmt(x.nextRec, d)}' : 'REC —', C.down,
              x.nextPyr > 0 ? 'PYR ${fmt(x.nextPyr, d)}' : 'PYR —'),
        ]),
        const SizedBox(height: 16),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton(
            style: OutlinedButton.styleFrom(
              foregroundColor: C.down,
              side: BorderSide(color: C.down.withValues(alpha: 0.6)),
              padding: const EdgeInsets.symmetric(vertical: 12),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
            onPressed: x.pos == 0
                ? null
                : () async {
                    final ok = await confirmDanger(
                      context,
                      '${x.symbol} basket close?',
                      'REAL account: all ${x.pos} DREA positions on ${x.symbol} close at market price and the pair goes to HALT. This cannot be undone.',
                      'Yes, close',
                    );
                    if (ok && context.mounted) await _send(context, {'action': 'close_symbol', 'symbol': x.symbol});
                  },
            child: Text('${x.symbol} basket close', style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
        ),
      ]),
    );
  }

  static double _pow10(int d) {
    var v = 1.0;
    for (var i = 0; i < d; i++) {
      v *= 10;
    }
    return v;
  }

  Widget _kv(String k, String v, Color vc, String sub) => Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(k.toUpperCase(), style: const TextStyle(color: C.muted, fontSize: 10, letterSpacing: 1)),
          Text(v, style: TextStyle(color: vc, fontWeight: FontWeight.w700, fontFeatures: tabular)),
          Text(sub, style: const TextStyle(color: C.muted, fontSize: 11, fontFeatures: tabular)),
        ]),
      );
}

class _Segmented extends StatelessWidget {
  const _Segmented({required this.items, required this.selected, required this.colors, required this.onTap});
  final List<String> items;
  final int selected;
  final List<Color> colors;
  final void Function(int) onTap;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(color: C.panel2, borderRadius: BorderRadius.circular(14)),
        child: Row(children: [
          for (var i = 0; i < items.length; i++)
            Expanded(
              child: GestureDetector(
                onTap: () => onTap(i),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: selected == i ? colors[i] : Colors.transparent,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(items[i],
                      style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 13,
                          color: selected == i ? (colors[i] == C.down ? Colors.white : C.accentInk) : C.muted)),
                ),
              ),
            ),
        ]),
      );
}
