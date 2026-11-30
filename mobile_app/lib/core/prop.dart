/// Prop-firm challenge rules, keyed by MT5 login (same numbers as the website's PropPanel).
class PropStage {
  const PropStage(this.name, this.targetPct, this.note);
  final String name;
  final double targetPct;
  final String note;
}

class PropRules {
  const PropRules({
    required this.firm,
    required this.plan,
    required this.initial,
    required this.stages,
    required this.stage,
    required this.payoutSplit,
    required this.dailyLossPct,
    required this.maxLossPct,
    required this.minProfitDays,
    required this.profitDayPct,
    required this.inactivityDays,
    required this.eaDailyStop,
    required this.eaFloor,
    required this.eaProfitLock,
    this.manualOnly = false,
  });
  /// true: the EA never trades on its own (Pairs shows only BUY/SELL); false: Smart AUTO + BUY/SELL
  final bool manualOnly;
  final String firm, plan;
  final double initial;
  final List<PropStage> stages;
  final int stage; // index into stages where the account is now
  final double payoutSplit;
  final double dailyLossPct, maxLossPct, profitDayPct;
  final int minProfitDays, inactivityDays;
  final double eaDailyStop, eaFloor, eaProfitLock;

  PropStage get current => stages[stage.clamp(0, stages.length - 1)];
}

const propAccounts = <int, PropRules>{
  26950738: PropRules(
    firm: 'The5ers',
    plan: r'$5K High Stakes',
    initial: 5000,
    stages: [
      PropStage('Step 1', 10, 'Evaluation'),
      PropStage('Step 2', 5, 'Evaluation'),
      PropStage('Funded', 10, 'First payout'),
      PropStage(r'Scale up $7.5K', 10, 'Bigger account'),
    ],
    stage: 0,
    payoutSplit: 80,
    dailyLossPct: 5,
    maxLossPct: 10,
    minProfitDays: 3,
    profitDayPct: 0.5,
    inactivityDays: 30,
    eaDailyStop: 220,
    eaFloor: 4600,
    eaProfitLock: 0, // off: no daily profit cap
  ),
};
