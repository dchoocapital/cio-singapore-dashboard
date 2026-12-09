import { Info, Shield } from 'lucide-react';
import { BASELINE_ANCHORS } from '../../../data/baselineDec2026';
import { useCioStore } from '../../../store/cioStore';
import type { FxModelOutput } from '../model';

interface FxKpiStripProps {
  fxState: FxModelOutput;
}

function fmtSignedPct(val: number): string {
  const safe = Math.abs(val) < 0.005 ? 0 : val;
  return `${safe >= 0 ? '+' : '-'}${Math.abs(safe).toFixed(2)}% p.a.`;
}

function fmtSignedPips(pips: number): string {
  return `${pips >= 0 ? '+' : ''}${pips} pips`;
}

const SNEER_TONE: Record<FxModelOutput['masSneer']['tone'], string> = {
  amber: 'bg-amber-50/70 border-amber-200 text-amber-900',
  slate: 'bg-slate-50 border-slate-200 text-slate-800',
  emerald: 'bg-emerald-50/70 border-emerald-200 text-emerald-900',
};

export function FxKpiStrip({ fxState }: FxKpiStripProps) {
  const showLinearBreakdown = useCioStore((s) => s.showLinearBreakdown);
  const toggleLinearBreakdown = useCioStore((s) => s.toggleLinearBreakdown);
  const setSneerBandPct = useCioStore((s) => s.setSneerBandPct);
  const pcSdlRateMode = useCioStore((s) => s.pcSdlRateMode);
  const setPcSdlRateMode = useCioStore((s) => s.setPcSdlRateMode);

  const { usdSgd, audSgd, activeTenor, masSneer } = fxState;
  const shortDate = BASELINE_ANCHORS.asOf.replace(/,\s*\d{4}$/, '');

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
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="inline-flex items-center rounded-md bg-slate-100 p-0.5 border border-slate-200 text-[10.5px]"
            role="group"
            aria-label="Senior Direct Lending Rate Mode"
            title="Toggle whether Senior Direct Lending local yield floats live with active-tenor SOFR OIS (default institutional convention) or stays fixed for scenario comparison."
          >
            <span className="px-1.5 text-slate-500 font-medium">Sr. DL:</span>
            {(['floating', 'fixed'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                data-testid={`btn-pc-mode-${mode}`}
                onClick={() => setPcSdlRateMode(mode)}
                className={`px-1.5 py-0.5 rounded font-semibold transition ${
                  pcSdlRateMode === mode
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'floating' ? 'Floating SOFR' : 'Fixed'}
              </button>
            ))}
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
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex justify-between text-xs text-slate-500">
            <span>USD/SGD Spot</span>
            <span className="text-slate-400">{shortDate}</span>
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
            <span
              className={
                usdSgd.forwardPointsPips < 0 ? 'text-rose-700' : 'text-emerald-700'
              }
            >
              ({fmtSignedPips(usdSgd.forwardPointsPips)})
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex justify-between text-xs text-slate-500">
            <span>AUD/SGD Spot</span>
            <span className="text-slate-400">{shortDate}</span>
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
            <span
              className={
                audSgd.forwardPointsPips < 0 ? 'text-rose-700' : 'text-emerald-700'
              }
            >
              ({fmtSignedPips(audSgd.forwardPointsPips)})
            </span>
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

      {/* MAS S$NEER Band Overlay & Dynamic Equity vs. Fixed Income Hedge Ratio Policy */}
      <div
        data-testid="p4-mas-sneer-card"
        className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] tabular-nums ${SNEER_TONE[masSneer.tone]}`}
      >
        <div className="flex items-start gap-2 max-w-xl">
          <Shield className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold">
                MAS S$NEER Policy Band Overlay:
              </span>
              <span
                data-testid="sneer-band-value"
                className="font-bold px-1.5 py-0.5 rounded bg-white/80 border border-current/15"
              >
                {masSneer.sneerBandPct >= 0 ? '+' : ''}
                {masSneer.sneerBandPct.toFixed(2)}% ({masSneer.bandZone})
              </span>
            </div>
            <p className="opacity-85 mt-0.5 leading-snug">{masSneer.guidance}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            <span className="text-[10.5px] font-medium opacity-80 whitespace-nowrap">
              Band (−2% to +2%):
            </span>
            <input
              type="range"
              min={-2}
              max={2}
              step={0.05}
              value={masSneer.sneerBandPct}
              aria-label="MAS S$NEER band position"
              data-testid="slider-mas-sneer"
              onChange={(e) => setSneerBandPct(parseFloat(e.target.value))}
              className="w-28 cursor-pointer"
            />
          </label>

          <div className="flex items-center gap-2">
            <div className="px-2.5 py-1 rounded-lg bg-white/85 border border-slate-200/80 text-slate-900">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-500 font-semibold">
                Dynamic Equity Hedge
              </div>
              <div
                data-testid="sneer-equity-hedge-ratio"
                className="text-xs font-bold text-slate-900"
              >
                {masSneer.equityHedgeRatioPct}% (0–50% Range)
              </div>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-white/85 border border-slate-200/80 text-slate-900">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-500 font-semibold">
                FI &amp; Private Credit
              </div>
              <div className="text-xs font-bold text-slate-900">
                {masSneer.fixedIncomePolicyLabel}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
