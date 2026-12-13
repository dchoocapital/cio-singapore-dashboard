import { useCioStore, type SubSectionState } from '../../store/cioStore';
import { MacroSubScoresCard } from './components/MacroSubScoresCard';
import { RegimeQuadrantCard } from './components/RegimeQuadrantCard';
import type { RegimeModelOutput } from './model';

interface Pillar1RegimeProps {
  regime: RegimeModelOutput;
}

const REGIME_BADGE_TONE: Record<RegimeModelOutput['regimeTone'], string> = {
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

const P1_SUBS: Array<{ id: SubSectionState['p1']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'quadrant', label: '1A Quadrant' },
  { id: 'subscores', label: '1B Indicators' },
];

export function Pillar1Regime({ regime }: Pillar1RegimeProps) {
  const subView = useCioStore((s) => s.subSections.p1);
  const setSubSection = useCioStore((s) => s.setSubSection);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-white shrink-0">
                01 · Macro
              </span>
              <h2 className="text-sm font-semibold text-slate-900">
                Macro &amp; Micro Regime Monitor
              </h2>
              {regime.hasOverrides && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                  What-If
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {regime.isBorderline && (
                <span
                  data-testid="p1-borderline-badge"
                  title="Within ±3 pts of the (50, 50) quadrant threshold — transitional regime"
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-600"
                >
                  Borderline
                </span>
              )}
              <span
                data-testid="p1-active-regime-badge"
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${REGIME_BADGE_TONE[regime.regimeTone]}`}
              >
                {regime.activeRegime}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Tracks where we sit in the Growth vs. Inflation cycle and how macro, earnings, and liquidity momentum have shifted over the past 3 years.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {P1_SUBS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubSection('p1', tab.id)}
              className={`px-2 py-0.5 rounded text-[11px] transition ${
                subView === tab.id
                  ? 'bg-slate-900 text-white font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {(subView === 'all' || subView === 'quadrant') && (
        <RegimeQuadrantCard regime={regime} />
      )}

      {(subView === 'all' || subView === 'subscores') && (
        <MacroSubScoresCard regime={regime} />
      )}
    </div>
  );
}
