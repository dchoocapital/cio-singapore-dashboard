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
  const fx = useCioStore((s) => s.fx);
  const saveSnapshot = useCioStore((s) => s.saveSnapshot);
  const setBriefModalOpen = useCioStore((s) => s.setBriefModalOpen);

  const usdRet = derived.fxState.usdSgd.exactReturnPct;
  const usdRetLabel = `${usdRet >= 0 ? '+' : '-'}${Math.abs(usdRet).toFixed(2)}%`;
  const activeTenor = derived.fxState.activeTenor;
  const usdPips = derived.fxState.usdSgd.forwardPointsPips;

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
                Regime Monitor • Crisis &amp; Risk-On Matrix • Multi-Asset OW/UW View • USD/SGD &amp; AUD/SGD CIP Hedge Cost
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
                title={`USD/SGD ${activeTenor} Fwd ${derived.fxState.usdSgd.forwardOutright.toFixed(4)} (${usdPips >= 0 ? '+' : ''}${usdPips} pips) | MAS S$NEER Eq Hedge: ${derived.fxState.sneer.equityHedgeRatioPct}%`}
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

        {/* Compact Live Market & FX Anchor Strip */}
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar py-2 border-t border-slate-800/80 text-xs text-slate-300 tabular-nums">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 shrink-0">
            Key Anchors
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">US 10Y</span>
            <span className="font-semibold text-white">{BASELINE_ANCHORS.us10y.toFixed(2)}%</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">SG 10Y SGS</span>
            <span className="font-semibold text-white">{BASELINE_ANCHORS.sg10y.toFixed(2)}%</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">AU 10Y ACGB</span>
            <span className="font-semibold text-white">{BASELINE_ANCHORS.au10y.toFixed(2)}%</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">USD/SGD</span>
            <span className="font-semibold text-white">{BASELINE_ANCHORS.usdSgdSpot.toFixed(4)}</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">AUD/SGD</span>
            <span className="font-semibold text-white">{BASELINE_ANCHORS.audSgdSpot.toFixed(4)}</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">SOFR / SORA</span>
            <span className="font-semibold text-white">
              {fx.sofr.toFixed(2)}% / {fx.sora.toFixed(2)}%
            </span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">S&amp;P 500</span>
            <span className="font-semibold text-white">
              {BASELINE_ANCHORS.sp500.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-slate-400">({BASELINE_ANCHORS.sp500FwdPe.toFixed(1)}x)</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">SG STI</span>
            <span className="font-semibold text-white">
              {BASELINE_ANCHORS.sgSti.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-400">VIX</span>
            <span className="font-semibold text-amber-300">{BASELINE_ANCHORS.vix.toFixed(2)}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
