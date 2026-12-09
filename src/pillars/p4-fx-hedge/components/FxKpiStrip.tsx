import { Info } from 'lucide-react';
import { BASELINE_ANCHORS } from '../../../data/baselineDec2026';
import { useCioStore } from '../../../store/cioStore';
import type { FxModelOutput } from '../model';

interface FxKpiStripProps {
  fxState: FxModelOutput;
}

function fmtSignedPct(val: number): string {
  return `${val >= 0 ? '+' : '-'}${Math.abs(val).toFixed(2)}% p.a.`;
}

function fmtSignedPips(pips: number): string {
  return `${pips >= 0 ? '+' : ''}${pips} pips`;
}

export function FxKpiStrip({ fxState }: FxKpiStripProps) {
  const showLinearBreakdown = useCioStore((s) => s.showLinearBreakdown);
  const toggleLinearBreakdown = useCioStore((s) => s.toggleLinearBreakdown);

  const { usdSgd, audSgd, activeTenor } = fxState;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-slate-700">
            Sub-Section 4A • Spot, {activeTenor} Forward Points &amp; Exact Compounding CIP Hedge Cost
          </span>
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200 tabular-nums">
            As of {BASELINE_ANCHORS.asOf}
          </span>
        </div>
        <button
          type="button"
          onClick={toggleLinearBreakdown}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition"
        >
          <Info className="w-3 h-3" />
          <span>
            {showLinearBreakdown
              ? 'Hide Exact vs. Linear CIP Breakdown'
              : 'Show Exact vs. Linear CIP Breakdown'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex justify-between text-xs text-slate-500">
            <span>USD/SGD Spot</span>
            <span className="text-slate-400">Dec 5</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {BASELINE_ANCHORS.usdSgdSpot.toFixed(4)}
          </div>
          <div
            data-testid="kpi-usd-fwd"
            className="text-[11px] text-slate-600 mt-0.5 font-medium"
          >
            {activeTenor} Fwd:{' '}
            <span className="text-slate-900 font-semibold">
              {usdSgd.forwardOutright.toFixed(4)}
            </span>{' '}
            <span className="text-rose-700">({fmtSignedPips(usdSgd.forwardPointsPips)})</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex justify-between text-xs text-slate-500">
            <span>AUD/SGD Spot</span>
            <span className="text-slate-400">Dec 5</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {BASELINE_ANCHORS.audSgdSpot.toFixed(4)}
          </div>
          <div
            data-testid="kpi-aud-fwd"
            className="text-[11px] text-slate-600 mt-0.5 font-medium"
          >
            {activeTenor} Fwd:{' '}
            <span className="text-slate-900 font-semibold">
              {audSgd.forwardOutright.toFixed(4)}
            </span>{' '}
            <span className="text-rose-700">({fmtSignedPips(audSgd.forwardPointsPips)})</span>
          </div>
        </div>

        <div
          className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200"
          title={`Exact ${activeTenor} CIP: SORA ${usdSgd.soraPct.toFixed(2)}% vs SOFR OIS ${usdSgd.foreignRatePct.toFixed(2)}% + ${usdSgd.basisBps} bps basis = ${fmtSignedPct(usdSgd.exactReturnPct)} | Linear: ${fmtSignedPct(usdSgd.linearReturnPct)}`}
        >
          <div className="flex justify-between text-xs text-amber-800 font-medium">
            <span>USD → SGD Hedge</span>
            <span>Exact CIP {activeTenor}</span>
          </div>
          <div
            data-testid="kpi-usd-hedge"
            className="text-2xl font-bold text-amber-900 mt-1"
          >
            {fmtSignedPct(usdSgd.exactReturnPct)}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">
            {showLinearBreakdown
              ? `Linear: ${fmtSignedPct(usdSgd.linearReturnPct)} (Diff: ${
                  usdSgd.compoundingDiffBps >= 0 ? '+' : ''
                }${usdSgd.compoundingDiffBps} bps)`
              : `OIS ${usdSgd.foreignRatePct.toFixed(2)}% vs SORA ${usdSgd.soraPct.toFixed(2)}% • ${usdSgd.basisBps >= 0 ? '+' : ''}${usdSgd.basisBps} bps`}
          </div>
        </div>

        <div
          className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200"
          title={`Exact ${activeTenor} CIP: SORA ${audSgd.soraPct.toFixed(2)}% vs RBA OIS ${audSgd.foreignRatePct.toFixed(2)}% + ${audSgd.basisBps} bps basis = ${fmtSignedPct(audSgd.exactReturnPct)} | Linear: ${fmtSignedPct(audSgd.linearReturnPct)}`}
        >
          <div className="flex justify-between text-xs text-rose-800 font-medium">
            <span>AUD → SGD Hedge</span>
            <span>Exact CIP {activeTenor}</span>
          </div>
          <div
            data-testid="kpi-aud-hedge"
            className="text-2xl font-bold text-rose-900 mt-1"
          >
            {fmtSignedPct(audSgd.exactReturnPct)}
          </div>
          <div className="text-[11px] text-rose-700 mt-0.5">
            {showLinearBreakdown
              ? `Linear: ${fmtSignedPct(audSgd.linearReturnPct)} (Diff: ${
                  audSgd.compoundingDiffBps >= 0 ? '+' : ''
                }${audSgd.compoundingDiffBps} bps)`
              : `OIS ${audSgd.foreignRatePct.toFixed(2)}% vs SORA ${audSgd.soraPct.toFixed(2)}% • ${audSgd.basisBps >= 0 ? '+' : ''}${audSgd.basisBps} bps`}
          </div>
        </div>
      </div>
    </div>
  );
}
