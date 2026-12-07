import {
  useCioStore,
  type SleeveFilter,
  type SubSectionState,
} from '../../store/cioStore';
import { FactorScorecardDrawer } from './components/FactorScorecardDrawer';
import { HouseViewTable } from './components/HouseViewTable';
import type { HouseViewComputedRow } from './model';

interface Pillar3HouseViewProps {
  rows: HouseViewComputedRow[];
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
  { id: 'table', label: 'House View Grid' },
  { id: 'scorecard', label: '4-Factor Scorecard' },
];

export function Pillar3HouseView({ rows }: Pillar3HouseViewProps) {
  const sleeveFilter = useCioStore((s) => s.sleeveFilter);
  const setSleeveFilter = useCioStore((s) => s.setSleeveFilter);
  const subView = useCioStore((s) => s.subSections.p3);
  const setSubSection = useCioStore((s) => s.setSubSection);

  const overrideCount = rows.filter((r) => r.isOverridden).length;
  const signFlipCount = rows.filter((r) => r.scenarioMetric?.signFlipped).length;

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
              Click any 5-dot conviction bar to log a CIO Override against the 4-factor Model Baseline. SGD-hedged yields sync live with Pillar 4 &amp; 12M E[R] with Pillar 5.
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
      </div>

      {(subView === 'all' || subView === 'table') && <HouseViewTable rows={rows} />}

      {(subView === 'all' || subView === 'scorecard') && (
        <FactorScorecardDrawer rows={rows} />
      )}
    </section>
  );
}
