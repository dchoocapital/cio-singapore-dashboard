import { useCioStore, type SubSectionState } from '../../store/cioStore';
import { FxKpiStrip } from './components/FxKpiStrip';
import { HedgedYieldChart } from './components/HedgedYieldChart';
import { RateSimulatorPanel } from './components/RateSimulatorPanel';
import type { FxModelOutput, HedgedYieldRow } from './model';

interface Pillar4FxHedgeProps {
  fxState: FxModelOutput;
  hedgedYieldRows: HedgedYieldRow[];
}

const P4_SUBS: Array<{ id: SubSectionState['p4']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'kpi', label: 'KPI Strip' },
  { id: 'simulator', label: 'Rate Simulator' },
  { id: 'chart', label: 'Hedged Yield Chart' },
];

export function Pillar4FxHedge({
  fxState,
  hedgedYieldRows,
}: Pillar4FxHedgeProps) {
  const subView = useCioStore((s) => s.subSections.p4);
  const setSubSection = useCioStore((s) => s.setSubSection);
  const resetFx = useCioStore((s) => s.resetFx);

  const showKpi = subView === 'all' || subView === 'kpi';
  const showSim = subView === 'all' || subView === 'simulator';
  const showChart = subView === 'all' || subView === 'chart';

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-white">
                Pillar 4
              </span>
              <h2 className="text-sm font-semibold text-slate-900">
                Currency &amp; FX Hedge Cost Monitor (SGD Base Investor Lens)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Exact compounding covered-interest-parity (CIP) hedge return from SOFR / RBA vs. SORA, synced live to Pillar 2 Tripwires &amp; Pillar 3 SGD-hedged yields.
            </p>
          </div>
          <button
            type="button"
            onClick={resetFx}
            className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            Reset Rates to Market
          </button>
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

      {(showSim || showChart) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
          {showSim && (
            <div className={showChart ? 'lg:col-span-4' : 'lg:col-span-12'}>
              <RateSimulatorPanel sneer={fxState.sneer} />
            </div>
          )}
          {showChart && (
            <div className={showSim ? 'lg:col-span-8' : 'lg:col-span-12'}>
              <HedgedYieldChart rows={hedgedYieldRows} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
