import { RotateCcw } from 'lucide-react';
import {
  useCioStore,
  type SleeveFilter,
  type SubSectionState,
} from '../../store/cioStore';
import type { FxModelOutput } from '../p4-fx-hedge/model';
import { FactorScorecardDrawer } from './components/FactorScorecardDrawer';
import { HouseViewTable } from './components/HouseViewTable';
import {
  computeActiveTiltSummary,
  type ActiveTiltSummary,
  type HouseViewComputedRow,
} from './model';

const TILT_TONE_CLASSES: Record<ActiveTiltSummary['tone'], string> = {
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  blue: 'bg-blue-50 text-blue-800 border-blue-200',
};

interface Pillar3HouseViewProps {
  rows: HouseViewComputedRow[];
  fxState: FxModelOutput;
}

const SLEEVE_OPTIONS: Array<{ id: SleeveFilter; label: string }> = [
  { id: 'all', label: 'All Sleeves' },
  { id: 'Equities', label: 'Equities' },
  { id: 'Gov Rates', label: 'Gov Rates' },
  { id: 'Credit', label: 'Credit' },
  { id: 'Private Credit', label: 'Private Credit' },
];

const P3_SUBS: Array<{ id: SubSectionState['p3']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'table', label: '3A House View Grid' },
  { id: 'scorecard', label: '3B Scorecard & Indicators' },
];

export function Pillar3HouseView({ rows, fxState }: Pillar3HouseViewProps) {
  const sleeveFilter = useCioStore((s) => s.sleeveFilter);
  const setSleeveFilter = useCioStore((s) => s.setSleeveFilter);
  const subView = useCioStore((s) => s.subSections.p3);
  const setSubSection = useCioStore((s) => s.setSubSection);
  const resetHouseViewIndicators = useCioStore((s) => s.resetHouseViewIndicators);

  const overrideCount = rows.filter((r) => r.isOverridden).length;
  const signFlipCount = rows.filter((r) => r.scenarioMetric?.signFlipped).length;
  const totalIndicatorOverrides = rows.reduce(
    (sum, r) => sum + r.indicatorOverrideCount,
    0
  );
  const activeTilt = computeActiveTiltSummary(rows);

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-red-600 text-white">
                Pillar 3
              </span>
              <h2 className="text-sm font-semibold text-slate-900">
                CIO House View Matrix (5-Dot Conviction Grid)
              </h2>
              <span
                data-testid="p3-active-tilt-pill"
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border tabular-nums ${TILT_TONE_CLASSES[activeTilt.tone]}`}
              >
                OW: {activeTilt.owCount} (+{activeTilt.owDots}) • UW: {activeTilt.uwCount} (
                {activeTilt.uwDots > 0 ? `-${activeTilt.uwDots}` : '0'}) •{' '}
                {activeTilt.statusLabel}
              </span>
              {totalIndicatorOverrides > 0 && (
                <span
                  data-testid="p3-whatif-badge"
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 tabular-nums"
                >
                  What-If ({totalIndicatorOverrides})
                </span>
              )}
              {overrideCount > 0 && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 tabular-nums">
                  {overrideCount} CIO Override{overrideCount > 1 ? 's' : ''}
                </span>
              )}
              {signFlipCount > 0 && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 tabular-nums">
                  {signFlipCount} Scenario Sign Flip{signFlipCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Computed bottom-up from 31 observable asset indicators (+3 live-derived) + neutral-centered Pillar 1, 2 &amp; 4 engines. Click any asset to inspect What-If inputs or click 5-dot bars to log a CIO Override.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            {SLEEVE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSleeveFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md transition ${
                  sleeveFilter === opt.id
                    ? 'font-semibold bg-slate-900 text-white'
                    : 'font-medium bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {P3_SUBS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubSection('p3', tab.id)}
                className={`px-2 py-0.5 rounded text-[11px] transition ${
                  subView === tab.id
                    ? 'bg-red-600 text-white font-semibold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] tabular-nums">
              <span
                data-testid="p3-fx-tenor-pill"
                className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-semibold"
              >
                FX Hedge ({fxState.activeTenor}): USD{' '}
                {fxState.usdSgd.exactReturnPct >= 0 ? '+' : ''}
                {fxState.usdSgd.exactReturnPct.toFixed(2)}% | AUD{' '}
                {fxState.audSgd.exactReturnPct >= 0 ? '+' : ''}
                {fxState.audSgd.exactReturnPct.toFixed(2)}%
              </span>
              <span
                data-testid="p3-sneer-pill"
                className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-medium"
              >
                S$NEER {fxState.sneer.bandLabel} • Eq Hdg {fxState.sneer.equityHedgeRatioPct}%
              </span>
            </div>

            {totalIndicatorOverrides > 0 && (
              <button
                type="button"
                data-testid="btn-reset-p3-indicators"
                onClick={() => resetHouseViewIndicators()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-semibold transition"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset All Inputs</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {(subView === 'all' || subView === 'table') && (
        <HouseViewTable rows={rows} fxState={fxState} />
      )}

      {(subView === 'all' || subView === 'scorecard') && (
        <FactorScorecardDrawer rows={rows} />
      )}
    </section>
  );
}
