import { BookmarkPlus, FileText, ShieldCheck } from 'lucide-react';
import { BASELINE_ANCHORS } from '../data/baselineDec2026';
import type { DerivedCioState } from '../store/cioStore';
import { useCioStore } from '../store/cioStore';

interface ExecutiveHeaderProps {
  derived: DerivedCioState;
}

const REGIME_PILL_STYLES: Record<DerivedCioState['regime']['regimeTone'], string> = {
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  slate: 'bg-slate-700/60 text-slate-200 border-slate-600',
};

const CRISIS_PILL_STYLES: Record<DerivedCioState['crisis']['tone'], string> = {
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
};

const RORO_PILL_STYLES: Record<DerivedCioState['roro']['tone'], string> = {
  rose: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  slate: 'bg-slate-700/60 text-slate-200 border-slate-600',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  blue: 'bg-blue-500/15 text-blue-300 border-blue-400/30',
};

export function ExecutiveHeader({ derived }: ExecutiveHeaderProps) {
  const saveSnapshot = useCioStore((s) => s.saveSnapshot);
  const setBriefModalOpen = useCioStore((s) => s.setBriefModalOpen);

  const usdRet = derived.fxState.usdSgd.exactReturnPct;
  const usdRetLabel = `${usdRet >= 0 ? '+' : '-'}${Math.abs(usdRet).toFixed(2)}%`;
  const activeTenor = derived.fxState.activeTenor;
  const usdPips = derived.fxState.usdSgd.forwardPointsPips;

  const marketDataItems = [
    { label: 'US 10Y', value: `${BASELINE_ANCHORS.us10y.toFixed(2)}%` },
    { label: 'SG 10Y SGS', value: `${BASELINE_ANCHORS.sg10y.toFixed(2)}%` },
    { label: 'AU 10Y ACGB', value: `${BASELINE_ANCHORS.au10y.toFixed(2)}%` },
    { label: 'USD/SGD', value: BASELINE_ANCHORS.usdSgdSpot.toFixed(4) },
    { label: 'AUD/SGD', value: BASELINE_ANCHORS.audSgdSpot.toFixed(4) },
    {
      label: 'SOFR / SORA',
      value: `${derived.fxState.spotSofrPct.toFixed(2)}% / ${derived.fxState.spotSoraPct.toFixed(2)}%`,
    },
    {
      label: 'S&P 500',
      value: BASELINE_ANCHORS.sp500.toLocaleString('en-US', {
        minimumFractionDigits: 2,
      }),
      suffix: `(${BASELINE_ANCHORS.sp500FwdPe.toFixed(1)}x)`,
    },
    {
      label: 'SG STI',
      value: BASELINE_ANCHORS.sgSti.toLocaleString('en-US', {
        minimumFractionDigits: 2,
      }),
    },
    {
      label: 'VIX',
      value: BASELINE_ANCHORS.vix.toFixed(2),
      highlightClass: 'text-amber-300',
    },
  ];

  return (
    <header className="bg-slate-950 text-white border-b-2 border-red-600 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-white">
                  CIO House View &amp; Market Monitor
                </h1>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  SGD Lens • {BASELINE_ANCHORS.asOf}
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Regime Monitor • Systemic Stress &amp; RORO • Multi-Asset OW/UW View • USD/SGD &amp; AUD/SGD CIP Hedge Cost
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="hidden xl:flex items-center gap-2 text-xs tabular-nums mr-1">
              <span
                data-testid="hdr-regime-pill"
                className={`px-2.5 py-1 rounded-full border font-medium ${REGIME_PILL_STYLES[derived.regime.regimeTone]}`}
              >
                Regime: {derived.regime.activeRegime}
              </span>
              <span
                data-testid="hdr-crisis-pill"
                className={`px-2.5 py-1 rounded-full border font-medium ${CRISIS_PILL_STYLES[derived.crisis.tone]}`}
              >
                Stress: {derived.crisis.score}/100
              </span>
              <span
                data-testid="hdr-roro-pill"
                className={`px-2.5 py-1 rounded-full border font-medium ${RORO_PILL_STYLES[derived.roro.tone]}`}
              >
                RORO: {derived.roro.score}/100
              </span>
              <span
                data-testid="hdr-hedge-pill"
                title={`USD/SGD ${activeTenor} Fwd ${derived.fxState.usdSgd.forwardOutright.toFixed(4)} (${usdPips >= 0 ? '+' : ''}${usdPips} pips) | B/E Spot ${derived.fxState.usdSgd.breakEvenSpot.toFixed(4)}`}
                className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-200 border border-slate-700 font-medium"
              >
                USD/SGD {activeTenor} Hedge: {usdRetLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={saveSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save View</span>
            </button>
            <button
              type="button"
              onClick={() => setBriefModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white shadow-sm transition"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Generate CIO Brief</span>
            </button>
          </div>
        </div>

        {/* Live Scrolling Market Data Strip (Pauses on Hover) */}
        <div
          data-testid="market-data-bar"
          className="flex items-center py-2 border-t border-slate-800/80 text-xs text-slate-300 tabular-nums"
        >
          <span
            data-testid="market-data-label"
            className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 shrink-0 pr-3 mr-1 border-r border-slate-800 bg-slate-950 z-10"
          >
            Market Data
          </span>

          <div
            className="market-ticker-viewport relative flex-1 overflow-hidden"
            title="Hover to pause Market Data ticker"
          >
            {/* Subtle edge fade masks */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-slate-950 to-transparent z-10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-slate-950 to-transparent z-10"
            />

            <div className="market-ticker-track">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="flex items-center shrink-0"
                >
                  {marketDataItems.map((item) => (
                    <div
                      key={`${dupIdx}-${item.label}`}
                      className="flex items-center gap-1.5 shrink-0 px-3"
                    >
                      <span className="text-slate-400">{item.label}</span>
                      <span
                        className={`font-semibold ${
                          item.highlightClass ?? 'text-white'
                        }`}
                      >
                        {item.value}
                      </span>
                      {item.suffix && (
                        <span className="text-slate-400">{item.suffix}</span>
                      )}
                      <span
                        aria-hidden="true"
                        className="text-slate-700 pl-3 select-none"
                      >
                        |
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
