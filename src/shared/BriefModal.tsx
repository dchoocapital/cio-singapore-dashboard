import { Copy, Download, FileText, X } from 'lucide-react';
import {
  BASELINE_ANCHORS,
  SCENARIO_DEFINITIONS,
  STANCE_LABELS,
} from '../data/baselineDec2026';
import { useCioStore, type DerivedCioState } from '../store/cioStore';

interface BriefModalProps {
  derived: DerivedCioState;
}

export function generateCioBriefMarkdown(
  derived: DerivedCioState,
  scenarios: { base: number; upside: number; downside: number },
  fx: { sofr: number; rba: number; sora: number; basisBps: number }
): string {
  const { regime, crisis, roro, riskPosture, fxState, houseViewRows } = derived;
  const usdRet = fxState.usdSgd.exactReturnPct;
  const audRet = fxState.audSgd.exactReturnPct;
  const fmtRet = (v: number) => `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(2)}%`;
  const fmtPips = (p: number) => `${p >= 0 ? '+' : ''}${p} pips`;

  const cipCurveRows = fxState.usdSgdCurve.map((uPt, idx) => {
    const aPt = fxState.audSgdCurve[idx];
    return `| ${uPt.tenor}${uPt.tenor === fxState.activeTenor ? ' (Active)' : ''} | ${uPt.forwardOutright.toFixed(4)} (${fmtPips(uPt.forwardPointsPips)}) | ${fmtRet(uPt.exactReturnPct)} p.a. | ${aPt.forwardOutright.toFixed(4)} (${fmtPips(aPt.forwardPointsPips)}) | ${fmtRet(aPt.exactReturnPct)} p.a. |`;
  });

  const usdActiveTrend = fxState.usdMonthlyTrend.statsByTenor[fxState.activeTenor];
  const audActiveTrend = fxState.audMonthlyTrend.statsByTenor[fxState.activeTenor];
  const fmtBps = (bps: number) => `${bps >= 0 ? '+' : ''}${bps} bps`;

  const oisOverrideSummary = [
    ...fxState.usdSgdCurve.flatMap((pt) => {
      const items: string[] = [];
      if (pt.foreignOverridden) items.push(`SOFR ${pt.tenor} OIS: ${pt.rawForeignOisPct.toFixed(2)}%`);
      if (pt.soraOverridden) items.push(`SORA ${pt.tenor} OIS: ${pt.rawSoraOisPct.toFixed(2)}%`);
      if (pt.basisOverridden) items.push(`USD/SGD ${pt.tenor} Basis: ${fmtBps(pt.rawBasisBps)}`);
      return items;
    }),
    ...fxState.audSgdCurve.flatMap((pt) => {
      const items: string[] = [];
      if (pt.foreignOverridden) items.push(`RBA ${pt.tenor} OIS: ${pt.rawForeignOisPct.toFixed(2)}%`);
      if (pt.basisOverridden) items.push(`AUD/SGD ${pt.tenor} Basis: ${fmtBps(pt.rawBasisBps)}`);
      return items;
    }),
  ].join(', ');

  const assetLines = houseViewRows.map((row) => {
    const stance = STANCE_LABELS[row.effectiveStance];
    const overrideNote = row.isOverridden
      ? ` (CIO Override vs. Model ${STANCE_LABELS[row.modelStance]})`
      : ' (Model Aligned)';
    const yld =
      row.hedgedYield && row.effectiveLocalYield !== null
        ? ` [${row.effectiveLocalYield.toFixed(2)}% ${row.asset.ccy} | ${row.hedgedYield.hedgedYieldPct.toFixed(2)}% SGD-hedged, ${
            row.hedgedYield.pickupVsSg10yBps >= 0 ? '+' : ''
          }${row.hedgedYield.pickupVsSg10yBps} bps vs SG 10Y]`
        : ` [${row.dynamicMetricLabel}]`;
    const expRet = row.scenarioMetric
      ? ` | 12M E[R]: ${row.scenarioMetric.expectedReturnPct >= 0 ? '+' : ''}${row.scenarioMetric.expectedReturnPct.toFixed(2)}%`
      : '';
    return `- **${row.asset.name}** — Tactical: ${stance}${overrideNote} | Strategic: ${row.strategic}${yld}${expRet} — ${row.driver}`;
  });

  const scenarioLines = SCENARIO_DEFINITIONS.map((sc) => {
    const prob = scenarios[sc.id];
    return `- **${sc.label} (${prob}%) — ${sc.title}:** ${sc.description} *Winners: ${sc.winners}*`;
  });

  const trajectorySummary = regime.trajectory
    .map((pt) => `${pt.shortLabel} (${pt.x}G/${pt.y}I ${pt.regime})`)
    .join(' → ');

  const overriddenIndicators = regime.subScores
    .flatMap((s) => s.indicators)
    .filter((ind) => ind.isOverridden)
    .map((ind) => `${ind.def.shortName}: ${ind.formattedValue} (vs ${ind.baselineValue})`)
    .join(', ');

  const overriddenRiskSignals = [
    ...crisis.indicators,
    ...roro.indicators,
    roro.goldMonitor,
  ]
    .filter((ind) => ind.isOverridden)
    .map((ind) => `${ind.def.shortName}: ${ind.formattedValue}`)
    .join(', ');

  const overriddenHouseViewIndicators = houseViewRows
    .flatMap((row) => [
      ...row.factorBreakdowns.fundamentals.indicators,
      ...row.factorBreakdowns.valuation.indicators,
      ...row.factorBreakdowns.momentum.indicators,
    ])
    .filter((ind) => !ind.readOnly && ind.isOverridden)
    .map((ind) => `${ind.shortName}: ${ind.formattedValue}`)
    .join(', ');

  const stressChannelSummary = crisis.tripwires
    .map((tw) => `${tw.label} ${tw.valueText}`)
    .join(', ');

  return [
    `# CIO House View & Market Monitor (SGD Multi-Asset)`,
    `Date: ${BASELINE_ANCHORS.asOf} | Horizon: 6–12M Tactical & 3–5Y Strategic`,
    ``,
    `## 1. Macro & Micro Regime + Overall Risk Gauge`,
    `- **Active Regime:** ${regime.activeRegime} (Growth ${regime.macroGrowthScore}/100, Inflation & Policy ${regime.inflationPolicyScore}/100, Micro Earnings ${regime.microEarningsScore}/100, Liquidity ${regime.liquidityRealRatesScore}/100)`,
    `- **3-Year Regime Trajectory:** ${trajectorySummary}`,
    `- **Soft Regime Probabilities:** Reflation ${regime.regimeProbabilities.reflation}% | Goldilocks ${regime.regimeProbabilities.goldilocks}% | Stagflation ${regime.regimeProbabilities.stagflation}% | Slowdown ${regime.regimeProbabilities.slowdown}%`,
    ...(overriddenIndicators
      ? [`- **Active Pillar 1 What-If Shocks:** ${overriddenIndicators}`]
      : []),
    `- **Systemic Stress Index (2A):** ${crisis.score}/100 (${crisis.band} • ${crisis.contagionLabel}) — ${stressChannelSummary} | SGD Carry Watch: ${crisis.sgdCarryWatch.valueText}`,
    `- **Cross-Asset RORO Appetite (2B):** ${roro.score}/100 (${roro.regimeLabel} • ${roro.breadth.summary}) | ${roro.goldDecoupling.label} (Gold ${roro.goldDecoupling.formattedValue} vs 200D)`,
    `- **2D Risk Posture:** ${riskPosture.label} — ${riskPosture.guidance}`,
    ...(overriddenRiskSignals
      ? [`- **Active Pillar 2 Risk Overrides:** ${overriddenRiskSignals}`]
      : []),
    ``,
    `## 2. CIO House View Matrix (Tactical 6–12M | Strategic 3–5Y)`,
    ...assetLines,
    ...(overriddenHouseViewIndicators
      ? [`- **Active Pillar 3 Indicator What-Ifs:** ${overriddenHouseViewIndicators}`]
      : []),
    ``,
    `## 3. Currency & Multi-Tenor FX Hedge Cost (Exact OIS CIP — Active Tenor: ${fxState.activeTenor})`,
    `- **USD/SGD Spot:** ${BASELINE_ANCHORS.usdSgdSpot.toFixed(4)} | ${fxState.activeTenor} Fwd: ${fxState.usdSgd.forwardOutright.toFixed(4)} (${fmtPips(fxState.usdSgd.forwardPointsPips)}, B/E Spot ${fxState.usdSgd.breakEvenSpot.toFixed(4)}) | Exact ${fxState.activeTenor} CIP Hedge Return: ${fmtRet(usdRet)} p.a. (SOFR ${fxState.activeTenor} OIS ${fxState.usdSgd.foreignRatePct.toFixed(2)}% vs. SORA ${fxState.activeTenor} OIS ${fxState.usdSgd.soraPct.toFixed(2)}% + ${fmtBps(fxState.usdSgd.basisBps)} basis; Ref SOFR ${fx.sofr.toFixed(2)}%; Linear: ${fmtRet(fxState.usdSgd.linearReturnPct)})`,
    `- **AUD/SGD Spot:** ${BASELINE_ANCHORS.audSgdSpot.toFixed(4)} | ${fxState.activeTenor} Fwd: ${fxState.audSgd.forwardOutright.toFixed(4)} (${fmtPips(fxState.audSgd.forwardPointsPips)}, B/E Spot ${fxState.audSgd.breakEvenSpot.toFixed(4)}) | Exact ${fxState.activeTenor} CIP Hedge Return: ${fmtRet(audRet)} p.a. (RBA ${fxState.activeTenor} OIS ${fxState.audSgd.foreignRatePct.toFixed(2)}% vs. SORA ${fxState.activeTenor} OIS ${fxState.audSgd.soraPct.toFixed(2)}% + ${fmtBps(fxState.audSgd.basisBps)} basis; Ref RBA ${fx.rba.toFixed(2)}%; Linear: ${fmtRet(fxState.audSgd.linearReturnPct)})`,
    `- **Tenor Execution (1Y vs. 3M Roll):** USD/SGD **${fxState.usdExecution.recommendation}** (${fmtBps(fxState.usdExecution.lockIn1yVsRoll3mBps)}) | AUD/SGD **${fxState.audExecution.recommendation}** (${fmtBps(fxState.audExecution.lockIn1yVsRoll3mBps)})`,
    `- **12M Monthly Hedge Cost Trend (Jan–Dec 2026, ${fxState.activeTenor}):** USD/SGD Avg ${fmtRet(usdActiveTrend.avg12mPct)} (Range ${fmtRet(usdActiveTrend.min12mPct)}–${fmtRet(usdActiveTrend.max12mPct)}, MoM ${fmtBps(usdActiveTrend.momChangeBps)}) | AUD/SGD Avg ${fmtRet(audActiveTrend.avg12mPct)} (Range ${fmtRet(audActiveTrend.min12mPct)}–${fmtRet(audActiveTrend.max12mPct)}, MoM ${fmtBps(audActiveTrend.momChangeBps)})`,
    ...(oisOverrideSummary
      ? [`- **Active Pillar 4 OIS Overrides:** ${oisOverrideSummary}`]
      : []),
    `- **MAS S$NEER Overlay:** ${fxState.sneer.bandLabel} → Global Equities Hedge: ${fxState.sneer.equityHedgeGuidance} | FI & Private Credit: ${fxState.sneer.fiPrivateCreditGuidance}`,
    ``,
    `| Tenor | USD/SGD Fwd (Pips) | USD/SGD Exact CIP | AUD/SGD Fwd (Pips) | AUD/SGD Exact CIP |`,
    `| :--- | :--- | :--- | :--- | :--- |`,
    ...cipCurveRows,
    ``,
    `## 4. 6–12M Forward Risk Scenarios (Sum = ${scenarios.base + scenarios.upside + scenarios.downside}%)`,
    ...scenarioLines,
  ].join('\n');
}

export function BriefModal({ derived }: BriefModalProps) {
  const open = useCioStore((s) => s.briefModalOpen);
  const setOpen = useCioStore((s) => s.setBriefModalOpen);
  const scenarios = useCioStore((s) => s.scenarios);
  const fx = useCioStore((s) => s.fx);
  const showToast = useCioStore((s) => s.showToast);

  if (!open) return null;

  const markdown = generateCioBriefMarkdown(derived, scenarios, fx);

  const handleCopy = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(markdown)
        .then(() => showToast('CIO Brief copied to clipboard'))
        .catch(() => showToast('Clipboard unavailable — use Download .md'));
    } else {
      showToast('Clipboard unavailable — use Download .md');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sg_cio_outlook_brief_${BASELINE_ANCHORS.asOfIso}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded CIO Brief (.md)');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-red-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              CIO House View &amp; Newsletter Brief
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close brief modal"
            onClick={() => setOpen(false)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 bg-slate-50">
          <pre
            data-testid="brief-markdown-output"
            className="whitespace-pre-wrap font-mono text-xs text-slate-800 leading-relaxed bg-white p-4 rounded-xl border border-slate-200"
          >
            {markdown}
          </pre>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            Includes live exact CIP SGD-hedged yields, regime state, scenarios, and edited CIO stances.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .md</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Brief</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
