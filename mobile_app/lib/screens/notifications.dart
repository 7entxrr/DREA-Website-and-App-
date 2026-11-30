import 'package:material_ui/material_ui.dart';

import '../core/push.dart';
import '../core/theme.dart';
import '../widgets/common.dart';

/// Which push notifications this phone gets, and their limits.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  final push = Push.instance;
  PushPrefs? p;
  bool loading = true, saving = false;
  final dd = TextEditingController();
  final margin = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final r = await push.loadPrefs();
    if (!mounted) return;
    setState(() {
      p = r ?? PushPrefs();
      dd.text = p!.ddLevels.map((v) => v % 1 == 0 ? v.toInt().toString() : '$v').join(', ');
      margin.text = p!.marginLevel.toStringAsFixed(0);
      loading = false;
    });
  }

  void _snack(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _save() async {
    final levels = dd.text
        .split(RegExp(r'[,\s]+'))
        .map((s) => double.tryParse(s))
        .whereType<double>()
        .where((v) => v > 0 && v <= 100)
        .toList()
      ..sort();
    p!
      ..ddLevels = levels.isEmpty ? [10, 20, 30] : levels
      ..marginLevel = double.tryParse(margin.text) ?? 300;
    setState(() => saving = true);
    final msg = await push.savePrefs(p!);
    if (!mounted) return;
    setState(() => saving = false);
    _snack(msg);
  }

  Future<void> _pickTime(bool start) async {
    final cur = start ? p!.quietStart : p!.quietEnd;
    final t = await showTimePicker(
      context: context,
      initialTime: cur.isEmpty
          ? TimeOfDay(hour: start ? 23 : 7, minute: 0)
          : TimeOfDay(hour: int.parse(cur.substring(0, 2)), minute: int.parse(cur.substring(3, 5))),
    );
    if (t == null) return;
    final s = '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
    setState(() => start ? p!.quietStart = s : p!.quietEnd = s);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: C.bg,
        surfaceTintColor: Colors.transparent,
        title: const Text('Notifications', style: TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: !push.ready
          ? Padding(
              padding: const EdgeInsets.all(24),
              child: Text(push.error ?? 'Notifications are not set up on this phone yet.',
                  style: const TextStyle(color: C.muted)),
            )
          : loading
              ? const Center(child: CircularProgressIndicator(color: C.accent))
              : ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 40), children: [
                  _group('🔴  Critical', 'Broker disconnect or login fail, Algo OFF, EA offline, drawdown, margin, safety halt, request limit',
                      p!.critical, (v) => setState(() => p!.critical = v)),
                  _group('📈  Trailing lot opened', 'Every trailing (PYR) lot and every new basket SEED · own sound', p!.trail,
                      (v) => setState(() => p!.trail = v)),
                  _group('🧯  Recovery lot opened', 'Every recovery lot · own sound', p!.rec, (v) => setState(() => p!.rec = v)),
                  _group('✅  Every SL / trailing close', 'Each position closed by SL, trailing stop or by hand, with its net · own sound', p!.sl,
                      (v) => setState(() => p!.sl = v)),
                  _group('🎯  Basket TP closes', 'When a basket closes at its take-profit, with the net result', p!.tp,
                      (v) => setState(() => p!.tp = v)),
                  _group('💰  Deposits & withdrawals', 'Money added to or taken out of the account', p!.money,
                      (v) => setState(() => p!.money = v)),
                  _group('🏁  FINISH pair done', 'A pair in FINISH mode closed its last basket', p!.finish,
                      (v) => setState(() => p!.finish = v)),
                  _group('📊  Daily report', 'Full summary at server midnight (03:30 IST in winter)', p!.daily,
                      (v) => setState(() => p!.daily = v)),
                  const SizedBox(height: 18),
                  const Text('LIMITS', style: TextStyle(color: C.muted, fontSize: 11, letterSpacing: 1.2)),
                  const SizedBox(height: 8),
                  Panel(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('Drawdown alerts at (%)', style: TextStyle(fontWeight: FontWeight.w600)),
                      TextField(controller: dd, keyboardType: TextInputType.text, decoration: const InputDecoration(hintText: '10, 20, 30')),
                      const SizedBox(height: 14),
                      const Text('Margin level alert below (%)', style: TextStyle(fontWeight: FontWeight.w600)),
                      TextField(controller: margin, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: '300')),
                    ]),
                  ),
                  const SizedBox(height: 18),
                  const Text('QUIET HOURS (IST)', style: TextStyle(color: C.muted, fontSize: 11, letterSpacing: 1.2)),
                  const SizedBox(height: 8),
                  Panel(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('TP, money and FINISH alerts wait until quiet hours end. Critical alerts and the daily report always come.',
                          style: TextStyle(color: C.muted, fontSize: 12)),
                      const SizedBox(height: 12),
                      Row(children: [
                        Expanded(child: _timeBtn('From', p!.quietStart, () => _pickTime(true))),
                        const SizedBox(width: 10),
                        Expanded(child: _timeBtn('To', p!.quietEnd, () => _pickTime(false))),
                      ]),
                      if (p!.quietStart.isNotEmpty || p!.quietEnd.isNotEmpty)
                        TextButton(
                          onPressed: () => setState(() {
                            p!.quietStart = '';
                            p!.quietEnd = '';
                          }),
                          child: const Text('Turn off quiet hours', style: TextStyle(color: C.muted)),
                        ),
                    ]),
                  ),
                  const SizedBox(height: 22),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: C.accent,
                      foregroundColor: C.accentInk,
                      padding: const EdgeInsets.symmetric(vertical: 15),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: saving ? null : _save,
                    child: Text(saving ? 'Saving…' : 'Save', style: const TextStyle(fontWeight: FontWeight.w800)),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: C.ink,
                      side: const BorderSide(color: C.line),
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: () async => _snack(await push.test()),
                    child: const Text('Send a test notification'),
                  ),
                ]),
    );
  }

  Widget _group(String title, String sub, bool v, ValueChanged<bool> on) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Panel(
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 2),
                Text(sub, style: const TextStyle(color: C.muted, fontSize: 12)),
              ]),
            ),
            Switch(value: v, onChanged: on, activeThumbColor: C.accentInk, activeTrackColor: C.accent),
          ]),
        ),
      );

  Widget _timeBtn(String l, String v, VoidCallback onTap) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: C.panel2, borderRadius: BorderRadius.circular(12)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l, style: const TextStyle(color: C.muted, fontSize: 11)),
            Text(v.isEmpty ? 'Off' : v, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          ]),
        ),
      );
}
