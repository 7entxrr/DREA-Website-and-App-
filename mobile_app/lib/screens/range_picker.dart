import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/store.dart';
import '../core/theme.dart';

class RangePills extends StatelessWidget {
  const RangePills({super.key, required this.store});
  final Store store;

  Future<void> _pickCustom(BuildContext context) async {
    final now = DateTime.fromMillisecondsSinceEpoch(store.serverNow * 1000, isUtc: true);
    final today = DateTime(now.year, now.month, now.day);
    final r = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2020),
      lastDate: today,
      initialDateRange: DateTimeRange(
        start: store.customFrom ?? today.subtract(const Duration(days: 6)),
        end: store.customTo ?? today,
      ),
      builder: (c, child) => Theme(
        data: Theme.of(c).copyWith(
          colorScheme: Theme.of(c).colorScheme.copyWith(primary: C.accent, onPrimary: C.accentInk, surface: C.panel),
        ),
        child: child!,
      ),
    );
    if (r != null) store.setCustom(r.start, r.end);
  }

  @override
  Widget build(BuildContext context) {
    final (f, t) = store.rangeKeys;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SizedBox(
        height: 42,
        child: ListView(scrollDirection: Axis.horizontal, children: [
          for (final r in RangeId.values)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: GestureDetector(
                onTap: () => r == RangeId.custom ? _pickCustom(context) : store.setRange(r),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: store.range == r ? C.accent : C.panel2,
                    borderRadius: BorderRadius.circular(30),
                  ),
                  child: Text(rangeLabels[r]!,
                      style: TextStyle(
                          fontWeight: FontWeight.w700, color: store.range == r ? C.accentInk : C.ink, fontSize: 14)),
                ),
              ),
            ),
        ]),
      ),
      const SizedBox(height: 10),
      Row(children: [
        const Icon(Icons.calendar_today_rounded, size: 14, color: C.muted),
        const SizedBox(width: 6),
        Text(f == t ? keyLabel(int.parse(f)) : '${keyLabel(int.parse(f))} — ${keyLabel(int.parse(t))}',
            style: const TextStyle(color: C.muted, fontSize: 13)),
        if (store.rangeLoading) ...[
          const SizedBox(width: 10),
          const SizedBox(width: 12, height: 12, child: CircularProgressIndicator(strokeWidth: 2, color: C.accent)),
        ],
      ]),
    ]);
  }
}
