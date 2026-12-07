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

export function FxKpiStrip({ fxState }: FxKpiStripProps) {
  const showLinearBreakdown = useCioStore((s) => s.showLinearBreakdown);
  const toggleLinearBreakdown = useCioStore((s) => s.toggleLinearBreakdown);

  const { usdSgd, audSgd } = fxState;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-700">
          Sub-Section 4A • Spot &amp; Exact Compounding CIP 1Y Implied Hedge Cost
        </span>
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
          <div className="text-[11px] text-slate-500 mt-0.5">
            5D range: {BASELINE_ANCHORS.usdSgd5dRange}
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
          <div className="text-[11px] text-slate-500 mt-0.5">
            5D range: {BASELINE_ANCHORS.audSgd5dRange}
          </div>
        </div>

        <div
          className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200"
          title={`Exact CIP: (1 + ${usdSgd.soraPct.toFixed(2)}%) / (1 + ${usdSgd.foreignRatePct.toFixed(2)}%) - 1 + ${usdSgd.basisBps} bps = ${fmtSignedPct(usdSgd.exactReturnPct)} | Linear: ${fmtSignedPct(usdSgd.linearReturnPct)}`}
        >
          <div className="flex justify-between text-xs text-amber-800 font-medium">
            <span>USD → SGD Hedge</span>
            <span>Exact CIP 1Y</span>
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
              : '(1+SORA)/(1+SOFR) − 1 + Basis'}
          </div>
        </div>

        <div
          className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200"
          title={`Exact CIP: (1 + ${audSgd.soraPct.toFixed(2)}%) / (1 + ${audSgd.foreignRatePct.toFixed(2)}%) - 1 + ${audSgd.basisBps} bps = ${fmtSignedPct(audSgd.exactReturnPct)} | Linear: ${fmtSignedPct(audSgd.linearReturnPct)}`}
        >
          <div className="flex justify-between text-xs text-rose-800 font-medium">
            <span>AUD → SGD Hedge</span>
            <span>Exact CIP 1Y</span>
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
              : '(1+SORA)/(1+RBA) − 1 + Basis'}
          </div>
        </div>
      </div>
    </div>
  );
}
