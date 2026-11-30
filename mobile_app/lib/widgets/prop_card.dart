import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/prop.dart';
import '../core/store.dart';
import '../core/theme.dart';
import 'common.dart';

/// The5ers-style challenge card: journey (Step 1 -> Step 2 -> Funded -> Scale up), profit target,
/// daily-loss room, max-loss room and the EA's own tighter stops. Same maths as the website panel.
class PropCard extends StatelessWidget {
  const PropCard({super.key, required this.store, required this.rules});
  final Store store;
  final PropRules rules;

  @override
  Widget build(BuildContext context) {
    final s = store.state!;
    final eq = s.account.equity, bal = s.account.balance;
    final today = store.todayHist;
    // day start = balance at the start of the server day (+ deposits made today, e.g. a new account)
    final ref = today?.startBalance != null ? today!.startBalance! + ((today.deposits ?? 0) > 0 ? today.deposits! : 0) : bal;
    final dailyLimit = rules.dailyLossPct / 100 * rules.initial;
    final dailyFloor = ref - dailyLimit;
    final dailyRoom = eq - dailyFloor;
    final maxFloor = rules.initial * (1 - rules.maxLossPct / 100);
    final maxLimit = rules.initial - maxFloor;
    final maxRoom = eq - maxFloor;
    final st = rules.current;
    final goal = st.targetPct / 100 * rules.initial;
    final made = eq - rules.initial;
    final minDay = rules.profitDayPct / 100 * rules.initial;
    final days = store.allHist?.days ?? const [];
    final profitDays = days.where((d) => d.trades > 0 && d.net >= minDay).length;
    final traded = days.where((d) => d.trades > 0).map((d) => d.day).toList();
    int? since;
    if (traded.isNotEmpty) {
      final k = traded.reduce((a, b) => a > b ? a : b).toString();
      final t = DateTime.utc(int.parse(k.substring(0, 4)), int.parse(k.substring(4, 6)), int.parse(k.substring(6, 8)));
      since = DateTime.fromMillisecondsSinceEpoch(s.serverTime * 1000, isUtc: true).difference(t).inDays;
    }

    final (statusText, statusColor) = eq <= maxFloor
        ? ('Max loss breached', C.down)
        : eq <= dailyFloor
            ? ('Daily loss breached', C.down)
            : eq <= ref - rules.eaDailyStop
                ? ('EA day-stop: flat until tomorrow', C.warn)
                : (made >= goal && profitDays >= rules.minProfitDays)
                    ? ('Target reached 🎉', C.accent)
                    : ('In progress', C.ink);

    return Panel(
      glow: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Tag(rules.firm, bg: C.violet.withValues(alpha: 0.2), fg: C.lavender),
          const SizedBox(width: 6),
          Tag(st.name),
          const Spacer(),
          Text(statusText, style: TextStyle(color: statusColor, fontWeight: FontWeight.w800, fontSize: 13)),
        ]),
        const SizedBox(height: 8),
        Text('${rules.plan} challenge', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        const Text('Live check against the firm rules and the EA stops', style: TextStyle(color: C.muted, fontSize: 12)),
        const SizedBox(height: 14),

        // journey
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          childAspectRatio: 1.75,
          children: [
            for (var i = 0; i < rules.stages.length; i++)
              _StageTile(rules: rules, i: i, made: made),
          ],
        ),
        const SizedBox(height: 10),

        _Box(
          title: '${st.name == 'Funded' ? 'First payout goal' : '${st.name} target'} (${fmt(st.targetPct, 0)}%)',
          right: usd(rules.initial + goal),
          value: '${money(made)} / ${usd(goal)}',
          valueColor: made >= 0 ? C.accent : C.down,
          pct: made / goal * 100,
          barColor: C.accent,
          foot: made >= goal ? 'Target hit' : '${usd(goal - made)} to go',
        ),
        const SizedBox(height: 8),
        _Box(
          title: 'Daily loss room (${fmt(rules.dailyLossPct, 0)}%)',
          right: 'floor ${usd(dailyFloor)}',
          value: '${usd(dailyRoom < 0 ? 0 : dailyRoom)} left',
          valueColor: _toneText(dailyRoom / dailyLimit * 100),
          pct: dailyRoom / dailyLimit * 100,
          barColor: _tone(dailyRoom / dailyLimit * 100),
          foot: 'Day start ${usd(ref)} · EA closes all at ${usd(ref - rules.eaDailyStop)}',
        ),
        const SizedBox(height: 8),
        _Box(
          title: 'Max loss room (${fmt(rules.maxLossPct, 0)}%)',
          right: 'floor ${usd(maxFloor)}',
          value: '${usd(maxRoom < 0 ? 0 : maxRoom)} left',
          valueColor: _toneText(maxRoom / maxLimit * 100),
          pct: maxRoom / maxLimit * 100,
          barColor: _tone(maxRoom / maxLimit * 100),
          foot: 'EA stops for good at ${usd(rules.eaFloor)}',
        ),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(child: _Mini('Profitable days', '$profitDays / ${rules.minProfitDays}', '≥ ${usd(minDay)}')),
          const SizedBox(width: 8),
          Expanded(
              child: _Mini('EA profit lock', rules.eaProfitLock > 0 ? usd(ref + rules.eaProfitLock) : 'Off',
                  rules.eaProfitLock > 0 ? 'today' : 'no cap')),
          const SizedBox(width: 8),
          Expanded(
              child: _Mini('Inactivity', since == null ? 'No trades' : '$since / ${rules.inactivityDays}d',
                  '${rules.inactivityDays}-day limit')),
        ]),
      ]),
    );
  }
}

Color _tone(double leftPct) => leftPct > 50 ? C.up : leftPct > 25 ? C.warn : C.down;
Color _toneText(double leftPct) => leftPct > 50 ? C.ink : leftPct > 25 ? C.warn : C.down;

class _StageTile extends StatelessWidget {
  const _StageTile({required this.rules, required this.i, required this.made});
  final PropRules rules;
  final int i;
  final double made;
  @override
  Widget build(BuildContext context) {
    final st = rules.stages[i];
    final done = i < rules.stage, now = i == rules.stage, locked = i > rules.stage;
    final goal = st.targetPct / 100 * rules.initial;
    final pct = now ? (made / goal * 100).clamp(0, 100).toDouble() : done ? 100.0 : 0.0;
    final payout = st.name == 'Funded';
    final border = now ? C.accent.withValues(alpha: 0.5) : done ? C.up.withValues(alpha: 0.3) : C.line;
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: now ? C.accent.withValues(alpha: 0.06) : C.panel2,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: border),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Text('${done ? '✓ ' : locked ? '🔒 ' : '▶ '}${st.name}',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
                fontSize: 12, fontWeight: FontWeight.w800, color: now ? C.accent : done ? C.up : C.muted)),
        Text('+\$${fmt(goal, 0)} (${fmt(st.targetPct, 0)}%)',
            style: TextStyle(fontWeight: FontWeight.w800, fontFeatures: tabular, color: locked ? C.muted : C.ink)),
        Text(
            payout
                ? 'You get ${fmt(rules.payoutSplit, 0)}% = \$${fmt(goal * rules.payoutSplit / 100, 0)}'
                : done
                    ? 'Passed'
                    : now
                        ? '${fmt(pct, 0)}% done'
                        : 'Locked',
            style: const TextStyle(color: C.muted, fontSize: 10)),
        ClipRRect(
          borderRadius: BorderRadius.circular(4),
          child: LinearProgressIndicator(
              value: pct / 100, minHeight: 4, backgroundColor: C.panel3, color: done ? C.up : C.accent),
        ),
      ]),
    );
  }
}

class _Box extends StatelessWidget {
  const _Box({
    required this.title,
    required this.right,
    required this.value,
    required this.valueColor,
    required this.pct,
    required this.barColor,
    required this.foot,
  });
  final String title, right, value, foot;
  final Color valueColor, barColor;
  final double pct;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: C.panel2, borderRadius: BorderRadius.circular(14)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(title, style: const TextStyle(color: C.muted, fontSize: 12))),
            Text(right, style: const TextStyle(color: C.muted, fontSize: 11, fontFeatures: tabular)),
          ]),
          const SizedBox(height: 2),
          Text(value,
              style: TextStyle(color: valueColor, fontSize: 19, fontWeight: FontWeight.w800, fontFeatures: tabular)),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: LinearProgressIndicator(
                value: (pct.isNaN ? 0 : pct.clamp(0, 100)) / 100, minHeight: 6, backgroundColor: C.panel3, color: barColor),
          ),
          const SizedBox(height: 4),
          Text(foot, style: const TextStyle(color: C.muted, fontSize: 11, fontFeatures: tabular)),
        ]),
      );
}

class _Mini extends StatelessWidget {
  const _Mini(this.label, this.value, this.sub);
  final String label, value, sub;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: C.panel2, borderRadius: BorderRadius.circular(12)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: const TextStyle(color: C.muted, fontSize: 10)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13, fontFeatures: tabular)),
          Text(sub, style: const TextStyle(color: C.dim, fontSize: 10)),
        ]),
      );
}
