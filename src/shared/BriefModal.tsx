import { useEffect } from 'react';
import { Copy, Download, FileText, X } from 'lucide-react';
import {
  BASELINE_ANCHORS,
  SCENARIO_DEFINITIONS,
  STANCE_LABELS,
} from '../data/baselineDec2026';
import { formatIndicatorValue } from '../data/regimeIndicatorsDec2026';
import {
  RISK_HISTORICAL_EPISODES,
  type HistoricalRiskEpisode,
} from '../data/riskGaugeIndicatorsDec2026';
import { computeActiveTiltSummary } from '../pillars/p3-house-view/model';
import {
  useCioStore,
  type AuditLogEntry,
  type DerivedCioState,
} from '../store/cioStore';

interface BriefModalProps {
  derived: DerivedCioState;
}

function formatSafeSignedPct(value: number): string {
  const safe = Math.abs(value) < 0.005 ? 0 : value;
  return `${safe >= 0 ? '+' : '-'}${Math.abs(safe).toFixed(2)}%`;
}

export function generateCioBriefMarkdown(
  derived: DerivedCioState,
  scenarios: { base: number; upside: number; downside: number },
  _fx?: {
    sofr: number;
    rba: number;
    sora: number;
    basisBps: number;
    sneerBandPct?: number;
  },
  auditLog: AuditLogEntry[] = [],
  activeRiskEpisodeId: HistoricalRiskEpisode['id'] | null = null
): string {
  const { regime, crisis, roro, riskPosture, riskMatrix, fxState, houseViewRows } =
    derived;
  const usdRet = fxState.usdSgd.exactReturnPct;
  const audRet = fxState.audSgd.exactReturnPct;
  const fmtRet = (v: number) => formatSafeSignedPct(v);
  const fmtPips = (p: number) => `${p >= 0 ? '+' : ''}${p} pips`;
  const fmtBps = (bps: number) => `${bps >= 0 ? '+' : ''}${bps} bps`;

  const activeEpisode = activeRiskEpisodeId
    ? RISK_HISTORICAL_EPISODES.find((ep) => ep.id === activeRiskEpisodeId) ?? null
    : null;

  const cipCurveRows = fxState.usdSgdCurve.map((uPt, idx) => {
    const aPt = fxState.audSgdCurve[idx];
    return `| ${uPt.tenor}${uPt.tenor === fxState.activeTenor ? ' (Active)' : ''} | ${uPt.forwardOutright.toFixed(4)} (${fmtPips(uPt.forwardPointsPips)}) | ${fmtRet(uPt.exactReturnPct)} p.a. | ${aPt.forwardOutright.toFixed(4)} (${fmtPips(aPt.forwardPointsPips)}) | ${fmtRet(aPt.exactReturnPct)} p.a. |`;
  });

  const usdActiveTrend = fxState.usdMonthlyTrend.statsByTenor[fxState.activeTenor];
  const audActiveTrend = fxState.audMonthlyTrend.statsByTenor[fxState.activeTenor];
  const trendFirstLabel = fxState.usdMonthlyTrend.points[0]?.label ?? 'Jan 26';
  const trendLastLabel =
    fxState.usdMonthlyTrend.points[fxState.usdMonthlyTrend.points.length - 1]?.label ??
    'Dec 26';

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

  const riskMatrixLines = riskMatrix.map(
    (row) =>
      `| ${row.sleeve} | ${row.trendLabel} | ${row.valuationLabel} (${row.valuationBucket}) | ${row.signal}${row.crisisOverridden ? ' [Crisis Gate Active]' : ''} |`
  );
  const crisisGateActive = riskMatrix.some((row) => row.crisisOverridden);

  const activeTilt = computeActiveTiltSummary(houseViewRows);
  const netTiltText =
    activeTilt.netTiltDots > 0
      ? `+${activeTilt.netTiltDots}`
      : `${activeTilt.netTiltDots}`;

  const assetLines = houseViewRows.map((row) => {
    const stance = STANCE_LABELS[row.effectiveStance];
    const overrideNote = row.isOverridden
      ? ` (CIO Override vs. Model ${STANCE_LABELS[row.modelStance]})`
      : ' (Model Aligned)';
    const yld =
      row.hedgedYield && row.effectiveLocalYield !== null
        ? row.asset.ccy === 'SGD'
          ? ` [${row.effectiveLocalYield.toFixed(2)}% SGD Base Benchmark]`
          : ` [${row.effectiveLocalYield.toFixed(2)}% ${row.asset.ccy} | ${row.hedgedYield.hedgedYieldPct.toFixed(2)}% SGD-hedged, ${
              row.hedgedYield.pickupVsSg10yBps >= 0 ? '+' : ''
            }${row.hedgedYield.pickupVsSg10yBps} bps vs SG 10Y]`
        : ` [${row.dynamicMetricLabel}]`;
    const expRet = row.scenarioMetric
      ? ` | 12M E[R]: ${fmtRet(row.scenarioMetric.expectedReturnPct)}${
          row.scenarioMetric.signFlipped ? ' [SIGN FLIP]' : ''
        }`
      : '';
    return `- **${row.asset.name}** — Tactical: ${stance}${overrideNote} | Strategic: ${row.strategic}${yld}${expRet} — ${row.driver}`;
  });

  const signFlippedRows = houseViewRows.filter((r) => r.scenarioMetric?.signFlipped);
  const signFlipSummary = signFlippedRows
    .map((r) => {
      const m = r.scenarioMetric!;
      return `${r.asset.name} (${fmtRet(m.baselineExpectedReturnPct)} → ${fmtRet(m.expectedReturnPct)})`;
    })
    .join('; ');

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
    .map((ind) => {
      const formattedBaseline = formatIndicatorValue(
        ind.baselineValue,
        ind.def.unit,
        ind.def.decimals,
        ind.def.signed
      );
      return `${ind.def.shortName}: ${ind.formattedValue} (vs ${formattedBaseline})`;
    })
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

  const masSneer = fxState.masSneer;
  const sneerSign = masSneer.sneerBandPct >= 0 ? '+' : '';

  const auditLines =
    auditLog.length > 0
      ? auditLog.slice(0, 15).map((entry) => {
          const actionTag =
            entry.action === 'reset-to-model'
              ? 'Reset to Model'
              : entry.action === 'snapshot-restore'
              ? 'Snapshot Restore'
              : 'CIO Override';
          return `- **${entry.timestamp}** — ${entry.assetName}: ${STANCE_LABELS[entry.priorStance]} → **${STANCE_LABELS[entry.newStance]}** (Model: ${STANCE_LABELS[entry.modelBaseline]} | ${actionTag})`;
        })
      : ['- No manual CIO conviction overrides recorded in this session (100% Model Aligned).'];

  return [
    `# CIO House View & Market Monitor (SGD Multi-Asset)`,
    `Date: ${BASELINE_ANCHORS.asOf} | Horizon: 6–12M Tactical & 3–5Y Strategic`,
    ``,
    `## 1. Macro & Micro Regime + Overall Risk Gauge`,
    `- **Active Regime:** ${regime.activeRegime} (Growth ${regime.macroGrowthScore}/100, Inflation & Policy ${regime.inflationPolicyScore}/100, Micro Earnings ${regime.microEarningsScore}/100, Liquidity ${regime.liquidityRealRatesScore}/100)`,
    `- **3-Year Regime Trajectory:** ${trajectorySummary}`,
    `- **Soft Regime Probabilities:** Reflation ${regime.regimeProbabilities.reflation}% | Goldilocks ${regime.regimeProbabilities.goldilocks}% | Stagflation ${regime.regimeProbabilities.stagflation}% | Slowdown ${regime.regimeProbabilities.slowdown}%`,
    ...(overriddenIndicators
      ? [`- **Active 01 Macro What-If Shocks:** ${overriddenIndicators}`]
      : []),
    `- **Systemic Stress Index (2A):** ${crisis.score}/100 (${crisis.band} • ${crisis.contagionLabel}) — ${stressChannelSummary} | SGD Carry Watch: ${crisis.sgdCarryWatch.valueText}`,
    `- **Cross-Asset RORO Appetite (2B):** ${roro.score}/100 (${roro.regimeLabel} • ${roro.breadth.summary}) | ${roro.goldDecoupling.label} (Gold ${roro.goldDecoupling.formattedValue} vs 200D)`,
    `- **2D Risk Posture:** ${riskPosture.label} — ${riskPosture.guidance}`,
    ...(activeEpisode
      ? [`- **Active Historical Risk Replay:** ${activeEpisode.label} (${activeEpisode.dateLabel}) — Live P4 basis add-on suspended to avoid double-counting funding stress.`]
      : []),
    ...(overriddenRiskSignals
      ? [`- **Active 02 Risk Overrides:** ${overriddenRiskSignals}`]
      : []),
    ``,
    `### 2C Dynamic Sleeve Risk Matrix${crisisGateActive ? ' (Crisis Gate Active)' : ''}`,
    `| Sleeve | Trend | Valuation | Dynamic Signal |`,
    `| :--- | :--- | :--- | :--- |`,
    ...riskMatrixLines,
    ``,
    `## 2. CIO House View Matrix (Tactical 6–12M | Strategic 3–5Y)`,
    `- **Portfolio Active-Tilt Balance:** ${activeTilt.statusLabel} (${activeTilt.owCount} OW / ${activeTilt.neutralCount} Neutral / ${activeTilt.uwCount} UW • Net ${netTiltText} active dots)`,
    ...assetLines,
    ...(overriddenHouseViewIndicators
      ? [`- **Active 03 House View Indicator What-Ifs:** ${overriddenHouseViewIndicators}`]
      : []),
    ``,
    `## 3. Currency & Multi-Tenor FX Hedge Cost (Exact OIS CIP — Active Tenor: ${fxState.activeTenor} | Snapshot As Of: ${BASELINE_ANCHORS.asOf})`,
    `- **USD/SGD Spot:** ${BASELINE_ANCHORS.usdSgdSpot.toFixed(4)} | ${fxState.activeTenor} Fwd: ${fxState.usdSgd.forwardOutright.toFixed(4)} (${fmtPips(fxState.usdSgd.forwardPointsPips)}, B/E Spot ${fxState.usdSgd.breakEvenSpot.toFixed(4)}) | Exact ${fxState.activeTenor} CIP Hedge Return: ${fmtRet(usdRet)} p.a. (SOFR ${fxState.activeTenor} OIS ${fxState.usdSgd.foreignRatePct.toFixed(2)}% vs. SORA ${fxState.activeTenor} OIS ${fxState.usdSgd.soraPct.toFixed(2)}% + ${fmtBps(fxState.usdSgd.basisBps)} basis; Ref SOFR ${fxState.spotSofrPct.toFixed(2)}%; Linear: ${fmtRet(fxState.usdSgd.linearReturnPct)})`,
    `- **AUD/SGD Spot:** ${BASELINE_ANCHORS.audSgdSpot.toFixed(4)} | ${fxState.activeTenor} Fwd: ${fxState.audSgd.forwardOutright.toFixed(4)} (${fmtPips(fxState.audSgd.forwardPointsPips)}, B/E Spot ${fxState.audSgd.breakEvenSpot.toFixed(4)}) | Exact ${fxState.activeTenor} CIP Hedge Return: ${fmtRet(audRet)} p.a. (RBA ${fxState.activeTenor} OIS ${fxState.audSgd.foreignRatePct.toFixed(2)}% vs. SORA ${fxState.activeTenor} OIS ${fxState.audSgd.soraPct.toFixed(2)}% + ${fmtBps(fxState.audSgd.basisBps)} basis; Ref RBA ${fxState.spotRbaPct.toFixed(2)}%; Linear: ${fmtRet(fxState.audSgd.linearReturnPct)})`,
    `- **MAS S$NEER Band & Dynamic Hedge Policy:** S$NEER at ${sneerSign}${masSneer.sneerBandPct.toFixed(2)}% (${masSneer.bandZone}) → Dynamic USD/AUD Equity Hedge Ratio: **${masSneer.equityHedgeRatioPct}%** (0–50% policy range) | Fixed Income & Private Credit: **${masSneer.fixedIncomeHedgeRatioPct}%** (${masSneer.fixedIncomePolicyLabel}; 90–100% locked policy). ${masSneer.guidance}`,
    `- **Tenor Execution (1Y vs. 3M Roll, incl. 3 bps 3M roll friction):** USD/SGD **${fxState.usdExecution.recommendation}** (${fmtBps(fxState.usdExecution.lockIn1yVsRoll3mBps)}) | AUD/SGD **${fxState.audExecution.recommendation}** (${fmtBps(fxState.audExecution.lockIn1yVsRoll3mBps)})`,
    `- **12M Monthly Hedge Cost Trend (${trendFirstLabel}–${trendLastLabel}, ${fxState.activeTenor}):** USD/SGD Avg ${fmtRet(usdActiveTrend.avg12mPct)} (Range ${fmtRet(usdActiveTrend.min12mPct)} to ${fmtRet(usdActiveTrend.max12mPct)}, MoM ${fmtBps(usdActiveTrend.momChangeBps)}) | AUD/SGD Avg ${fmtRet(audActiveTrend.avg12mPct)} (Range ${fmtRet(audActiveTrend.min12mPct)} to ${fmtRet(audActiveTrend.max12mPct)}, MoM ${fmtBps(audActiveTrend.momChangeBps)})`,
    ...(oisOverrideSummary
      ? [`- **Active 04 FX Hedge OIS Overrides:** ${oisOverrideSummary}`]
      : []),
    ``,
    `| Tenor | USD/SGD Fwd (Pips) | USD/SGD Exact CIP | AUD/SGD Fwd (Pips) | AUD/SGD Exact CIP |`,
    `| :--- | :--- | :--- | :--- | :--- |`,
    ...cipCurveRows,
    ``,
    `> *10Y FX Roll-Risk Disclosure:* Comparing 10Y foreign bonds (US 10Y, AU 10Y) hedged with rolling ${fxState.activeTenor} FX forwards against 10Y SG SGS locks currency carry only over the ${fxState.activeTenor} forward horizon and retains 9+ years of short-rate and cross-currency basis roll risk; full maturity-matched carry lock requires a 10Y cross-currency swap (CCS).`,
    ``,
    `## 4. 6–12M Forward Risk Scenarios (Sum = ${scenarios.base + scenarios.upside + scenarios.downside}%)`,
    ...scenarioLines,
    ...(signFlippedRows.length > 0
      ? [
          `- **Scenario Sign Flips (${signFlippedRows.length} sleeve${signFlippedRows.length > 1 ? 's' : ''}):** ${signFlipSummary}`,
        ]
      : []),
    ``,
    `> *12M E[R] Currency Basis Footnote:* Fixed Income and Private Credit expected returns are expressed on an SGD-hedged basis reflecting live Pillar 4 CIP carry; Equities reflect local/SGD total-return assumptions subject to the dynamic ${masSneer.equityHedgeRatioPct}% MAS S$NEER equity hedge overlay.`,
    ``,
    `## 5. Conviction Audit Log (${auditLog.length} recorded event${auditLog.length === 1 ? '' : 's'})`,
    ...auditLines,
  ].join('\n');
}

export function BriefModal({ derived }: BriefModalProps) {
  const open = useCioStore((s) => s.briefModalOpen);
  const setOpen = useCioStore((s) => s.setBriefModalOpen);
  const scenarios = useCioStore((s) => s.scenarios);
  const fx = useCioStore((s) => s.fx);
  const auditLog = useCioStore((s) => s.auditLog);
  const activeRiskEpisodeId = useCioStore((s) => s.activeRiskEpisodeId);
  const showToast = useCioStore((s) => s.showToast);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, setOpen]);

  if (!open) return null;

  const markdown = generateCioBriefMarkdown(
    derived,
    scenarios,
    fx,
    auditLog,
    activeRiskEpisodeId
  );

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
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="brief-modal-title"
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-red-600" />
            <h3
              id="brief-modal-title"
              className="text-sm font-semibold text-slate-900"
            >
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
            Includes live exact CIP SGD-hedged yields, MAS S$NEER policy, 2C matrix, sign flips, and audit trail.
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
