import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/store.dart';
import '../core/theme.dart';
import '../widgets/common.dart';
import 'range_picker.dart';

class HistoryScreen extends StatelessWidget {
  const HistoryScreen({super.key, required this.store});
  final Store store;

  @override
  Widget build(BuildContext context) {
    final h = store.rangeHist;
    final multi = store.multiDay;
    return RefreshIndicator(
      color: C.accent,
      onRefresh: store.loadRange,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 120), children: [
        const Text('Closed trades for any date', style: TextStyle(color: C.muted)),
        const Text('History', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
        const SizedBox(height: 14),
        RangePills(store: store),
        const SizedBox(height: 16),
        if (store.rangeErr != null && h == null)
          Panel(child: Text(store.rangeErr!, style: const TextStyle(color: C.down))),
        if (h == null && store.rangeErr == null)
          const Padding(
              padding: EdgeInsets.all(40),
              child: Center(child: CircularProgressIndicator(color: C.accent))),
        if (h != null) ...[
          Panel(
            glow: true,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Realized', style: TextStyle(color: C.muted)),
              Text(money(h.realized),
                  style: TextStyle(
                      fontSize: 30,
                      fontWeight: FontWeight.w800,
                      fontFeatures: tabular,
                      color: h.realized >= 0 ? C.accent : C.down)),
              Text('${h.trades} closed trades', style: const TextStyle(color: C.muted, fontSize: 12)),
            ]),
          ),
          const SizedBox(height: 12),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Panel(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(multi ? 'Balance (end)' : 'Balance (end of day)',
                      style: const TextStyle(color: C.muted, fontSize: 12)),
                  Text(h.endBalance == null ? '—' : usd(h.endBalance),
                      style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, fontFeatures: tabular)),
                  Text(
                    'Start ${h.startBalance == null ? '—' : usd(h.startBalance)}'
                    '${(h.deposits ?? 0) != 0 ? '\nDeposit ${money(h.deposits)}' : ''}',
                    style: const TextStyle(color: C.muted, fontSize: 11),
                  ),
                ]),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Panel(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('Max DD', style: TextStyle(color: C.muted, fontSize: 12)),
                  Text(h.maxDDPct == null ? '—' : '${fmt(h.maxDDPct)}%',
                      style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, fontFeatures: tabular)),
                  Text(
                    h.maxDDPct == null
                        ? 'No record'
                        : '${money(-(h.maxDDUsd ?? 0))}${h.maxDDTime > 0 ? '\n${dateTimeServer(h.maxDDTime)}' : ''}',
                    style: const TextStyle(color: C.muted, fontSize: 11),
                  ),
                ]),
              ),
            ),
          ]),
          if (multi && h.days.isNotEmpty) ...[
            const SizedBox(height: 12),
            Panel(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Column(children: [
                const Padding(
                  padding: EdgeInsets.fromLTRB(16, 6, 16, 6),
                  child: SectionTitle('By day'),
                ),
                for (final d in h.days)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    child: Row(children: [
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(keyLabel(d.day), style: const TextStyle(fontWeight: FontWeight.w700)),
                          Text(
                            'Balance ${d.balance == null ? '—' : usd(d.balance)}'
                            '${d.maxDDPct == null ? '' : ' · DD ${fmt(d.maxDDPct)}%'}',
                            style: const TextStyle(color: C.muted, fontSize: 12, fontFeatures: tabular),
                          ),
                        ]),
                      ),
                      Text(money(d.net),
                          style: TextStyle(
                              fontWeight: FontWeight.w800, fontFeatures: tabular, color: pnlColor(d.net))),
                    ]),
                  ),
              ]),
            ),
          ],
          const SizedBox(height: 12),
          Panel(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Column(children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 6, 16, 2),
                child: SectionTitle('Closed trades',
                    trailing: Text('${h.deals.length}', style: const TextStyle(color: C.muted))),
              ),
              if (h.deals.isEmpty)
                const Padding(
                    padding: EdgeInsets.all(24),
                    child: Text('No closed trades in this period', style: TextStyle(color: C.muted))),
              for (final d in h.deals.take(400)) DealTile(d, withDate: multi),
              if (h.deals.length > 400)
                const Padding(
                    padding: EdgeInsets.all(12),
                    child: Text('Showing the latest 400', style: TextStyle(color: C.muted, fontSize: 12))),
            ]),
          ),
        ],
      ]),
    );
  }
}
