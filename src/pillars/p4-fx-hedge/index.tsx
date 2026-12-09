import { RotateCcw } from 'lucide-react';
import { DEFAULT_FX } from '../../data/baselineDec2026';
import { DEFAULT_FX_TENOR, FX_TENORS } from '../../data/fxCurveDec2026';
import { useCioStore, type SubSectionState } from '../../store/cioStore';
import { CipTermCurveCard } from './components/CipTermCurveCard';
import { FxKpiStrip } from './components/FxKpiStrip';
import { HedgeCostTrendCard } from './components/HedgeCostTrendCard';
import { HedgedYieldChart } from './components/HedgedYieldChart';
import { RateSimulatorPanel } from './components/RateSimulatorPanel';
import type { FxModelOutput, HedgedYieldRow } from './model';

interface Pillar4FxHedgeProps {
  fxState: FxModelOutput;
  hedgedYieldRows: HedgedYieldRow[];
}

const P4_SUBS: Array<{ id: SubSectionState['p4']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'kpi', label: '4A KPI Strip' },
  { id: 'curve', label: '4B OIS Curve & Fwd Pts' },
  { id: 'trend', label: '4C 12M Monthly Trend' },
  { id: 'simulator', label: '4D Parallel Sim' },
  { id: 'chart', label: '4E Hedged Yield' },
];

export function Pillar4FxHedge({
  fxState,
  hedgedYieldRows,
}: Pillar4FxHedgeProps) {
  const subView = useCioStore((s) => s.subSections.p4);
  const setSubSection = useCioStore((s) => s.setSubSection);
  const fx = useCioStore((s) => s.fx);
  const activeTenor = useCioStore((s) => s.activeTenor);
  const setFxTenor = useCioStore((s) => s.setFxTenor);
  const resetFx = useCioStore((s) => s.resetFx);

  const isModified =
    activeTenor !== DEFAULT_FX_TENOR ||
    fxState.hasOisOverrides ||
    Math.abs(fx.sofr - DEFAULT_FX.sofr) > 1e-6 ||
    Math.abs(fx.rba - DEFAULT_FX.rba) > 1e-6 ||
    Math.abs(fx.sora - DEFAULT_FX.sora) > 1e-6 ||
    fx.basisBps !== DEFAULT_FX.basisBps ||
    Math.abs(fx.sneerBandPct - DEFAULT_FX.sneerBandPct) > 1e-6;

  const showKpi = subView === 'all' || subView === 'kpi';
  const showCurve = subView === 'all' || subView === 'curve';
  const showTrend = subView === 'all' || subView === 'trend';
  const showSim = subView === 'all' || subView === 'simulator';
  const showChart = subView === 'all' || subView === 'chart';

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-white">
                Pillar 4
              </span>
              <h2 className="text-sm font-semibold text-slate-900">
                Currency &amp; Multi-Tenor FX Hedge Cost Monitor (SGD Base Investor Lens)
              </h2>
              {isModified && (
                <span
                  data-testid="p4-modified-badge"
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 tabular-nums"
                >
                  What-If Active
                  {fxState.oisOverrideCount > 0 ? ` (${fxState.oisOverrideCount} OIS)` : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Direct (1M, 3M, 6M, 1Y) OIS CIP hedge cost &amp; 12-month monthly trend for USD/SGD &amp; AUD/SGD, synced live to Pillar 2 Carry Watch &amp; Funding Stress, Pillar 3 SGD-hedged yields, and CIO Brief.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div
              className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs tabular-nums"
              role="group"
              aria-label="Active FX hedge tenor"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-2">
                Tenor
              </span>
              {FX_TENORS.map((tenor) => (
                <button
                  key={tenor}
                  type="button"
                  data-testid={`btn-tenor-${tenor}`}
                  onClick={() => setFxTenor(tenor)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                    fxState.activeTenor === tenor
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tenor}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="btn-reset-fx"
              onClick={resetFx}
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Rates to Market</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {P4_SUBS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubSection('p4', tab.id)}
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

      {showKpi && <FxKpiStrip fxState={fxState} />}

      {showCurve && <CipTermCurveCard fxState={fxState} />}

      {showTrend && <HedgeCostTrendCard fxState={fxState} />}

      {(showSim || showChart) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
          {showSim && (
            <div className={showChart ? 'lg:col-span-4' : 'lg:col-span-12'}>
              <RateSimulatorPanel fxState={fxState} />
            </div>
          )}
          {showChart && (
            <div className={showSim ? 'lg:col-span-8' : 'lg:col-span-12'}>
              <HedgedYieldChart
                rows={hedgedYieldRows}
                sg10yBenchmarkPct={fxState.sg10yBenchmarkPct}
                activeTenor={fxState.activeTenor}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
