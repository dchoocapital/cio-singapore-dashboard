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

function formatSignedPct(value: number): string {
  const safe = Math.abs(value) < 0.005 ? 0 : value;
  return `${safe >= 0 ? '+' : '-'}${Math.abs(safe).toFixed(2)}%`;
}

export function ExecutiveHeader({ derived }: ExecutiveHeaderProps) {
  const saveSnapshot = useCioStore((s) => s.saveSnapshot);
  const setBriefModalOpen = useCioStore((s) => s.setBriefModalOpen);

  const usdRet = derived.fxState.usdSgd.exactReturnPct;
  const usdRetLabel = formatSignedPct(usdRet);
  const activeTenor = derived.fxState.activeTenor;
  const usdPips = derived.fxState.usdSgd.forwardPointsPips;

  // P2-1: Live Market Data Ticker wired directly to derived model outputs
  const us10yLive =
    derived.houseViewRows.find((r) => r.asset.id === 'fi-us')?.effectiveLocalYield ??
    BASELINE_ANCHORS.us10y;
  const sg10yLive = derived.fxState.sg10yBenchmarkPct;
  const au10yLive =
    derived.houseViewRows.find((r) => r.asset.id === 'fi-au')?.effectiveLocalYield ??
    BASELINE_ANCHORS.au10y;
  const sp500FwdPeLive =
    derived.houseViewRows
      .find((r) => r.asset.id === 'eq-us')
      ?.factorBreakdowns.valuation.indicators.find((i) => i.id === 'us-fwd-pe')?.value ??
    BASELINE_ANCHORS.sp500FwdPe;
  const vixLive =
    derived.crisis.indicators.find((i) => i.def.id === 'vix')?.value ??
    BASELINE_ANCHORS.vix;

  const vixHighlightClass =
    vixLive >= 28
      ? 'text-rose-400'
      : vixLive >= 18
      ? 'text-amber-300'
      : 'text-emerald-300';

  const marketDataItems: Array<{
    label: string;
    value: string;
    suffix?: string;
    highlightClass?: string;
  }> = [
    {
      label: 'US 10Y',
      value: `${us10yLive.toFixed(2)}%`,
      highlightClass:
        Math.abs(us10yLive - BASELINE_ANCHORS.us10y) > 1e-4 ? 'text-amber-300' : undefined,
    },
    {
      label: 'SG 10Y SGS',
      value: `${sg10yLive.toFixed(2)}%`,
      highlightClass:
        Math.abs(sg10yLive - BASELINE_ANCHORS.sg10y) > 1e-4 ? 'text-amber-300' : undefined,
    },
    {
      label: 'AU 10Y ACGB',
      value: `${au10yLive.toFixed(2)}%`,
      highlightClass:
        Math.abs(au10yLive - BASELINE_ANCHORS.au10y) > 1e-4 ? 'text-amber-300' : undefined,
    },
    {
      label: 'USD/SGD',
      value: BASELINE_ANCHORS.usdSgdSpot.toFixed(4),
      suffix: '(Spot)',
    },
    {
      label: 'AUD/SGD',
      value: BASELINE_ANCHORS.audSgdSpot.toFixed(4),
      suffix: '(Spot)',
    },
    {
      label: 'SOFR / SORA',
      value: `${derived.fxState.spotSofrPct.toFixed(2)}% / ${derived.fxState.spotSoraPct.toFixed(2)}%`,
      highlightClass: derived.fxState.hasOisOverrides ? 'text-amber-300' : undefined,
    },
    {
      label: 'S&P 500',
      value: BASELINE_ANCHORS.sp500.toLocaleString('en-US', {
        minimumFractionDigits: 2,
      }),
      suffix: `(${sp500FwdPeLive.toFixed(1)}x)`,
      highlightClass:
        Math.abs(sp500FwdPeLive - BASELINE_ANCHORS.sp500FwdPe) > 1e-4
          ? 'text-amber-300'
          : undefined,
    },
    {
      label: 'SG STI',
      value: BASELINE_ANCHORS.sgSti.toLocaleString('en-US', {
        minimumFractionDigits: 2,
      }),
    },
    {
      label: 'VIX',
      value: vixLive.toFixed(2),
      highlightClass: vixHighlightClass,
    },
  ];

  return (
    <header className="bg-slate-950 text-white border-b-2 border-red-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white truncate">
                  CIO House View &amp; Market Monitor
                </h1>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                  SGD Lens • {BASELINE_ANCHORS.asOf}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block truncate">
                Macro Regime • Stress &amp; RORO • Multi-Asset OW/UW • CIP FX Hedge
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] tabular-nums mr-1">
              <span
                data-testid="hdr-regime-pill"
                className={`px-2 py-0.5 rounded-full border font-medium whitespace-nowrap ${REGIME_PILL_STYLES[derived.regime.regimeTone]}`}
              >
                {derived.regime.activeRegime}
              </span>
              <span
                data-testid="hdr-crisis-pill"
                className={`px-2 py-0.5 rounded-full border font-medium whitespace-nowrap ${CRISIS_PILL_STYLES[derived.crisis.tone]}`}
              >
                Stress {derived.crisis.score}
              </span>
              <span
                data-testid="hdr-roro-pill"
                className={`px-2 py-0.5 rounded-full border font-medium whitespace-nowrap ${RORO_PILL_STYLES[derived.roro.tone]}`}
              >
                RORO {derived.roro.score}
              </span>
              <span
                data-testid="hdr-hedge-pill"
                title={`USD/SGD ${activeTenor} Fwd ${derived.fxState.usdSgd.forwardOutright.toFixed(4)} (${usdPips >= 0 ? '+' : ''}${usdPips} pips) | B/E Spot ${derived.fxState.usdSgd.breakEvenSpot.toFixed(4)}`}
                className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-700 font-medium whitespace-nowrap"
              >
                USD {activeTenor}: {usdRetLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={saveSnapshot}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save View</span>
            </button>
            <button
              type="button"
              onClick={() => setBriefModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white shadow-sm transition whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Generate CIO Brief</span>
            </button>
          </div>
        </div>

        {/* Live Scrolling Market Data Strip (Pauses on Hover) */}
        <div
          data-testid="market-data-bar"
          className="flex items-center py-1.5 border-t border-slate-800/80 text-xs text-slate-300 tabular-nums"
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
