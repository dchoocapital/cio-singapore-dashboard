import { useCioStore, type SubSectionState } from '../../store/cioStore';
import { ScenarioCards } from './components/ScenarioCards';
import { SnapshotHistoryCard } from './components/SnapshotHistoryCard';
import type { AssetScenarioMetric } from './model';

interface Pillar5ScenariosProps {
  scenarioMetrics: Record<string, AssetScenarioMetric>;
}

const P5_SUBS: Array<{ id: SubSectionState['p5']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'scenarios', label: 'Risk Scenarios' },
  { id: 'history', label: 'Snapshots & Audit' },
];

export function Pillar5Scenarios({ scenarioMetrics }: Pillar5ScenariosProps) {
  const subView = useCioStore((s) => s.subSections.p5);
  const setSubSection = useCioStore((s) => s.setSubSection);

  const showScenarios = subView === 'all' || subView === 'scenarios';
  const showHistory = subView === 'all' || subView === 'history';

  return (
    <section className="space-y-3">
      <div className="space-y-1.5 px-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-white shrink-0">
              05 · Scenarios
            </span>
            <h2 className="text-sm font-semibold text-slate-900">
              6–12M Forward Risk Scenarios &amp; Conviction Audit
            </h2>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {P5_SUBS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubSection('p5', tab.id)}
                className={`px-2 py-0.5 rounded text-[11px] transition ${
                  subView === tab.id
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 font-medium'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Stress-tests 12-month SGD expected returns (live-synced to 04 FX Hedge) across Base, Upside, and Downside macro paths and logs all CIO stance overrides.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {showScenarios && (
          <div className={showHistory ? 'lg:col-span-8' : 'lg:col-span-12'}>
            <ScenarioCards scenarioMetrics={scenarioMetrics} />
          </div>
        )}
        {showHistory && (
          <div className={showScenarios ? 'lg:col-span-4' : 'lg:col-span-12'}>
            <SnapshotHistoryCard />
          </div>
        )}
      </div>
    </section>
  );
}
