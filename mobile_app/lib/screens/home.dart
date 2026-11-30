import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/store.dart';
import '../core/theme.dart';
import '../widgets/charts.dart';
import '../widgets/common.dart';
import '../widgets/pair_icon.dart';
import '../widgets/prop_card.dart';
import '../core/prop.dart';

const _modes = ['RUN', 'FINISH', 'HALT'];

String _greeting() {
  final h = DateTime.now().hour;
  return h < 12 ? 'Good Morning,' : h < 17 ? 'Good Afternoon,' : 'Good Evening,';
}

String _title(String n) =>
    n.toLowerCase().split(' ').map((w) => w.isEmpty ? w : w[0].toUpperCase() + w.substring(1)).join(' ');

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, required this.store, required this.goTo, required this.onReport});
  final Store store;
  final void Function(int tab) goTo;
  final void Function(int day) onReport;

  @override
  Widget build(BuildContext context) {
    final s = store.state!;
    final a = s.account;
    final hist = store.todayHist;
    final st = hist == null ? null : Stats(hist);

    // per-pair cumulative realized today (sparklines)
    final spark = <String, List<double>>{};
    if (hist != null) {
      final asc = [...hist.deals]..sort((x, y) => x.time.compareTo(y.time));
      final run = <String, double>{};
      for (final d in asc) {
        final v = (run[d.symbol] ?? 0) + d.net;
        run[d.symbol] = v;
        (spark[d.symbol] ??= [0]).add(v);
      }
    }
    final realizedBy = {for (final x in hist?.bySymbol ?? const []) x.symbol: x.net};

    return RefreshIndicator(
      color: C.accent,
      onRefresh: () async {
        await store.refresh();
        await store.loadToday();
      },
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 120), children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_greeting(), style: const TextStyle(color: C.muted, fontSize: 14)),
              Text(_title(a.name), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            ]),
          ),
          if (propAccounts[a.login] != null) ...[
            Tag('PROP · ${propAccounts[a.login]!.firm}', bg: C.violet.withValues(alpha: 0.2), fg: C.lavender),
            const SizedBox(width: 6),
          ],
          Tag('Algo ${s.algo ? 'ON' : 'OFF'}',
              bg: s.algo ? C.accent : C.warn.withValues(alpha: 0.2), fg: s.algo ? C.accentInk : C.warn),
        ]),
        const SizedBox(height: 24),
        const Text('Total equity', style: TextStyle(color: C.muted, fontSize: 14)),
        Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: 10, runSpacing: 4, children: [
          BigMoney(a.equity),
          InrPill(a.equity, store.inrRate),
        ]),
        const SizedBox(height: 14),
        SizedBox(
          height: 38,
          child: ListView(scrollDirection: Axis.horizontal, children: [
            Chip2(label: 'Balance', value: usd(a.balance)),
            const SizedBox(width: 8),
            Chip2(label: 'Floating', value: money(a.profit), valueColor: pnlColor(a.profit)),
            const SizedBox(width: 8),
            Chip2(
                label: s.copies.isEmpty ? 'Today' : 'Today · ${s.copies.length + 1} accts',
                value: money(s.realizedAll),
                valueColor: s.realizedAll >= 0 ? C.accent : C.down),
            if (s.copies.isNotEmpty) ...[
              const SizedBox(width: 8),
              Chip2(
                  label: '#${a.login} bot',
                  value: money(s.today.realized),
                  valueColor: s.today.realized >= 0 ? C.accent : C.down),
            ],
            for (final c in s.copies) ...[
              const SizedBox(width: 8),
              Chip2(label: '#${c.login} copy', value: money(c.realized), valueColor: c.realized >= 0 ? C.accent : C.down),
            ],
            const SizedBox(width: 8),
            Chip2(label: 'DD', value: '${fmt(store.ddPct)}% · max ${fmt(s.today.maxDDPct ?? 0)}%'),
            if (a.credit > 0.005) ...[
              const SizedBox(width: 8),
              Chip2(label: 'Bonus', value: usd(a.credit)),
            ],
          ]),
        ),
        const SizedBox(height: 16),
        // realized today, all accounts together (bot + copy accounts), like the website
        Panel(
          glow: true,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(s.copies.isEmpty ? 'Realized today' : 'Realized today · ${s.copies.length + 1} accounts',
                style: const TextStyle(color: C.muted, fontSize: 13)),
            const SizedBox(height: 4),
            Text(money(s.realizedAll),
                style: TextStyle(
                    color: s.realizedAll >= 0 ? C.accent : C.down,
                    fontSize: 32,
                    fontWeight: FontWeight.w800,
                    fontFeatures: tabular)),
            if (s.copies.isNotEmpty) ...[
              const SizedBox(height: 10),
              for (final row in [
                ('#${a.login} (bot)', s.today.realized, false),
                for (final c in s.copies) ('#${c.login} (copy)', c.realized, c.ageSec > 30),
              ])
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Row(children: [
                    Expanded(
                        child: Text('${row.$1}${row.$3 ? ' · offline' : ''}',
                            style: const TextStyle(color: C.muted, fontSize: 13))),
                    Text(money(row.$2),
                        style: TextStyle(
                            color: row.$2 >= 0 ? C.accent : C.down, fontWeight: FontWeight.w700, fontFeatures: tabular)),
                  ]),
                ),
            ],
          ]),
        ),
        const SizedBox(height: 12),
        if (propAccounts[a.login] != null) ...[
          PropCard(store: store, rules: propAccounts[a.login]!),
          const SizedBox(height: 12),
        ],
        DrawdownCard(dd: store.ddPct, maxToday: s.today.maxDDPct ?? 0, maxAll: s.today.maxDDAllPct ?? 0),
        const SizedBox(height: 10),
        _ReportLink(onTap: () => onReport(int.parse(dayKey(store.serverNow, -1)))),
        const SizedBox(height: 22),
        SectionTitle('My Pairs',
            trailing: TextButton(
                onPressed: () => goTo(2), child: const Text('⊕ Controls', style: TextStyle(color: C.muted)))),
        const SizedBox(height: 10),
        SizedBox(
          height: 176,
          child: PageView.builder(
            controller: PageController(viewportFraction: 0.86),
            padEnds: false,
            itemCount: s.symbols.length,
            itemBuilder: (context, i) {
              final x = s.symbols[i];
              final r = realizedBy[x.symbol] ?? 0.0;
              final lime = i == 0, lav = i == 1;
              final onColor = lime || lav;
              final fg = onColor ? C.accentInk : C.ink;
              final sub = onColor ? C.accentInk.withValues(alpha: 0.65) : C.muted;
              return Padding(
                padding: const EdgeInsets.only(right: 12),
                child: GestureDetector(
                  onTap: () => goTo(2),
                  child: Container(
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(28),
                      border: onColor ? null : Border.all(color: C.line),
                      color: onColor ? null : C.panel2,
                      gradient: lime
                          ? const LinearGradient(colors: [Color(0xFFD6F75E), Color(0xFFB5E532)])
                          : lav
                              ? const LinearGradient(colors: [Color(0xFFC9C3FF), Color(0xFFA59CF5)])
                              : null,
                    ),
                    child: Stack(children: [
                      Positioned(
                          right: -40,
                          bottom: -70,
                          child: Container(
                              width: 190,
                              height: 190,
                              decoration: BoxDecoration(
                                  shape: BoxShape.circle, color: Colors.white.withValues(alpha: 0.14)))),
                      Padding(
                        padding: const EdgeInsets.all(18),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Row(children: [
                            PairIcon(x.symbol, size: 34),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(x.symbol, style: TextStyle(color: fg, fontWeight: FontWeight.w800)),
                                Text(pairName(x.symbol),
                                    overflow: TextOverflow.ellipsis, style: TextStyle(color: sub, fontSize: 11)),
                              ]),
                            ),
                            Tag(x.online ? (x.mode >= 0 && x.mode < 3 ? _modes[x.mode] : '?') : 'OFFLINE',
                                bg: onColor ? Colors.black87 : (x.mode == 0 ? C.accent : C.down.withValues(alpha: 0.2)),
                                fg: onColor ? C.accent : (x.mode == 0 ? C.accentInk : C.down)),
                          ]),
                          const Spacer(),
                          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text('Realized today', style: TextStyle(color: sub, fontSize: 11)),
                                Text(money(r),
                                    style: TextStyle(
                                        color: fg, fontSize: 28, fontWeight: FontWeight.w800, fontFeatures: tabular)),
                              ]),
                            ),
                            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                              Text('${x.sig == 1 ? 'BUY' : x.sig == -1 ? 'SELL' : 'WAIT'} · ${x.pos} pos',
                                  style: TextStyle(color: sub, fontSize: 11)),
                              Text(money(x.floating),
                                  style: TextStyle(
                                      color: fg, fontWeight: FontWeight.w800, fontSize: 16, fontFeatures: tabular)),
                            ]),
                          ]),
                        ]),
                      ),
                    ]),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 18),
        Panel(
          glow: true,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              const Expanded(child: SectionTitle('P/L curve (today)')),
              Tag('${s.today.realized >= 0 ? '↗' : '↘'} ${money(s.today.realized)}',
                  bg: s.today.realized >= 0 ? C.accent : C.down.withValues(alpha: 0.2),
                  fg: s.today.realized >= 0 ? C.accentInk : C.down),
            ]),
            const SizedBox(height: 12),
            AreaChart(
              data: st?.curve ?? const [],
              height: 190,
              formatY: money,
              formatX: (x) => timeServer(x.toInt()).substring(0, 5),
              empty: hist == null ? 'Loading…' : 'No trades closed today yet',
            ),
          ]),
        ),
        const SizedBox(height: 14),
        Panel(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const SectionTitle('Pair-wise P/L', sub: 'Which pair is earning what today'),
            const SizedBox(height: 14),
            HBars(bars: st?.pairBars ?? const [], formatY: money),
            if (st != null) ...[
              const Divider(height: 24),
              Row(children: [
                _mini('Trades', '${hist!.trades}'),
                _mini('Win rate', st.winRate == null ? '—' : '${fmt(st.winRate, 0)}%'),
                _mini('Profit factor', st.profitFactor == null ? '—' : fmt(st.profitFactor)),
              ]),
            ],
          ]),
        ),
        const SizedBox(height: 14),
        Panel(
          padding: EdgeInsets.zero,
          child: Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 8, 4),
              child: SectionTitle('Latest trades',
                  trailing: TextButton(
                      onPressed: () => goTo(1), child: const Text('See all →', style: TextStyle(color: C.muted)))),
            ),
            if ((hist?.deals ?? const []).isEmpty)
              const Padding(
                  padding: EdgeInsets.all(24),
                  child: Text('No trades closed today yet', style: TextStyle(color: C.muted))),
            for (final d in (hist?.deals ?? const []).take(7)) DealTile(d),
            const SizedBox(height: 6),
          ]),
        ),
      ]),
    );
  }

  Widget _mini(String l, String v) => Expanded(
        child: Column(children: [
          Text(l, style: const TextStyle(color: C.muted, fontSize: 11)),
          Text(v, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, fontFeatures: tabular)),
        ]),
      );
}


/// "Yesterday's report" shortcut on Home.
class _ReportLink extends StatelessWidget {
  const _ReportLink({required this.onTap});
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(22),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: const LinearGradient(colors: [Color(0xFFC9C3FF), Color(0xFFA59CF5)]),
          ),
          child: const Row(children: [
            Icon(Icons.summarize_rounded, color: C.accentInk),
            SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text("Yesterday's report", style: TextStyle(color: C.accentInk, fontWeight: FontWeight.w800, fontSize: 16)),
                Text('P&L, drawdown, pairs and more', style: TextStyle(color: Color(0xAA0A0A0B), fontSize: 12)),
              ]),
            ),
            Icon(Icons.chevron_right_rounded, color: C.accentInk),
          ]),
        ),
      );
}
