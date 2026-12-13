import { AlertTriangle, RotateCcw, TrendingUp } from 'lucide-react';
import { SCENARIO_DEFINITIONS } from '../../../data/baselineDec2026';
import { useCioStore } from '../../../store/cioStore';
import type { AssetScenarioMetric, ScenarioKey } from '../model';

interface ScenarioCardsProps {
  scenarioMetrics: Record<string, AssetScenarioMetric>;
}

const CARD_STYLES: Record<
  ScenarioKey,
  { container: string; title: string; badge: string; divider: string; winners: string }
> = {
  base: {
    container: 'border-2 border-slate-900 bg-slate-50/70',
    title: 'text-slate-900',
    badge: 'bg-slate-900 text-white',
    divider: 'border-slate-200',
    winners: 'text-slate-700',
  },
  upside: {
    container: 'border border-emerald-200 bg-emerald-50/40',
    title: 'text-emerald-800',
    badge: 'bg-emerald-600 text-white',
    divider: 'border-emerald-200',
    winners: 'text-emerald-800',
  },
  downside: {
    container: 'border border-rose-200 bg-rose-50/40',
    title: 'text-rose-800',
    badge: 'bg-rose-600 text-white',
    divider: 'border-rose-200',
    winners: 'text-rose-800',
  },
};

export function ScenarioCards({ scenarioMetrics }: ScenarioCardsProps) {
  const scenarios = useCioStore((s) => s.scenarios);
  const setScenarioProb = useCioStore((s) => s.setScenarioProb);
  const resetScenarios = useCioStore((s) => s.resetScenarios);

  const totalProb = scenarios.base + scenarios.upside + scenarios.downside;
  const signFlips = Object.values(scenarioMetrics).filter((m) => m.signFlipped);
  const negFlips = signFlips.filter(
    (m) => m.signFlipDirection === 'positive-to-negative'
  );
  const posFlips = signFlips.filter(
    (m) => m.signFlipDirection === 'negative-to-positive'
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-slate-900">
              Sub-Section 5A • 6–12M Forward Risk Scenarios (Interactive Probability Tree)
            </h3>
            <span
              data-testid="scenario-sum-badge"
              className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white tabular-nums"
            >
              Sum: {totalProb}%
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Drag any probability slider to stress-test 12M expected returns in 03 House View. Remaining weights auto-rebalance to 100%.
          </p>
        </div>

        <button
          type="button"
          onClick={resetScenarios}
          className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset 55/20/25</span>
        </button>
      </div>

      {signFlips.length > 0 && (
        <div
          data-testid="scenario-sign-flip-banner"
          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
            negFlips.length > 0 && posFlips.length === 0
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : posFlips.length > 0 && negFlips.length === 0
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {posFlips.length > 0 && negFlips.length === 0 ? (
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                negFlips.length > 0 && posFlips.length === 0
                  ? 'text-rose-600'
                  : 'text-amber-600'
              }`}
            />
          )}
          <span>
            {negFlips.length > 0 && posFlips.length === 0 ? (
              <>
                <strong>Downside Stress Alert:</strong> {negFlips.length} asset
                {negFlips.length > 1 ? 's' : ''} flipped from positive to negative 12M expected return in 03 House View.
              </>
            ) : posFlips.length > 0 && negFlips.length === 0 ? (
              <>
                <strong>Upside Reversal Alert:</strong> {posFlips.length} asset
                {posFlips.length > 1 ? 's' : ''} flipped from negative to positive 12M expected return in 03 House View.
              </>
            ) : (
              <>
                <strong>Expected Return Sign Flip Alert:</strong> {negFlips.length} turned negative and {posFlips.length} turned positive in 03 House View.
              </>
            )}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SCENARIO_DEFINITIONS.map((sc) => {
          const style = CARD_STYLES[sc.id];
          const prob = scenarios[sc.id];

          return (
            <div
              key={sc.id}
              className={`p-4 rounded-xl space-y-2.5 flex flex-col justify-between ${style.container}`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-bold uppercase tracking-wider ${style.title}`}
                  >
                    {sc.label}
                  </span>
                  <span
                    data-testid={`prob-badge-${sc.id}`}
                    className={`text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${style.badge}`}
                  >
                    {prob}%
                  </span>
                </div>

                <div className="text-sm font-semibold text-slate-900">{sc.title}</div>

                <div>
                  <input
                    type="range"
                    data-testid={`slider-prob-${sc.id}`}
                    aria-label={`${sc.label} probability`}
                    min={0}
                    max={100}
                    step={1}
                    value={prob}
                    onChange={(e) =>
                      setScenarioProb(sc.id, parseInt(e.target.value, 10))
                    }
                    className="w-full cursor-pointer"
                  />
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {sc.description}
                </p>
              </div>

              <div
                className={`pt-2 border-t text-[11px] font-medium ${style.divider} ${style.winners}`}
              >
                Winners: {sc.winners}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
        <span className="font-semibold text-slate-700">Currency Basis:</span>{' '}
        FI &amp; Private Credit: 100% SGD-hedged, live-synced to 04 FX Hedge; Foreign Equities: local + dynamic MAS S$NEER FX hedge policy.
      </p>
    </div>
  );
}
