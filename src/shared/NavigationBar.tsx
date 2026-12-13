import {
  Activity,
  ArrowLeftRight,
  Gauge,
  GitBranch,
  LayoutGrid,
  Table2,
} from 'lucide-react';
import {
  useCioStore,
  type ActiveView,
  type SubSectionState,
} from '../store/cioStore';

const NAV_TABS: Array<{
  id: ActiveView;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'all', label: 'Executive Board', icon: LayoutGrid },
  { id: 'p1', label: '01 · Macro', icon: Activity },
  { id: 'p2', label: '02 · Risk', icon: Gauge },
  { id: 'p3', label: '03 · House View', icon: Table2 },
  { id: 'p4', label: '04 · FX Hedge', icon: ArrowLeftRight },
  { id: 'p5', label: '05 · Scenarios', icon: GitBranch },
];

const SUBSECTION_CONFIG: Record<
  Exclude<ActiveView, 'all'>,
  Array<{ id: string; label: string }>
> = {
  p1: [
    { id: 'all', label: 'All Sub-Sections' },
    { id: 'quadrant', label: '1A. Quadrant Trajectory' },
    { id: 'subscores', label: '1B. Macro Sub-Scores' },
  ],
  p2: [
    { id: 'all', label: 'All Sub-Sections' },
    { id: 'crisis', label: '2A. Systemic Stress' },
    { id: 'roro', label: '2B. RORO Appetite' },
    { id: 'matrix', label: '2C. Risk-On Matrix' },
  ],
  p3: [
    { id: 'all', label: 'All Sub-Sections' },
    { id: 'table', label: '3A. House View Matrix' },
    { id: 'scorecard', label: '3B. 4-Factor Scorecard' },
  ],
  p4: [
    { id: 'all', label: 'All Sub-Sections' },
    { id: 'kpi', label: '4A. KPI Strip' },
    { id: 'curve', label: '4B. OIS Curve & Fwd Pts' },
    { id: 'trend', label: '4C. 12M Monthly Trend' },
    { id: 'chart', label: '4D. Hedged Yield' },
  ],
  p5: [
    { id: 'all', label: 'All Sub-Sections' },
    { id: 'scenarios', label: '5A. Risk Scenarios' },
    { id: 'history', label: '5B. Snapshots & Audit Log' },
  ],
};

export function NavigationBar() {
  const activeView = useCioStore((s) => s.activeView);
  const setActiveView = useCioStore((s) => s.setActiveView);
  const subSections = useCioStore((s) => s.subSections);
  const setSubSection = useCioStore((s) => s.setSubSection);

  const subOptions = activeView !== 'all' ? SUBSECTION_CONFIG[activeView] : null;

  return (
    <nav
      aria-label="Dashboard sections"
      className="bg-white border-b border-slate-200 shadow-xs"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-active={isActive ? 'true' : 'false'}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveView(tab.id)}
                className={`py-3 text-sm whitespace-nowrap flex items-center gap-1.5 border-b-2 transition ${
                  isActive
                    ? 'text-slate-900 border-red-600 font-semibold'
                    : 'text-slate-500 border-transparent hover:text-slate-900 font-medium'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {subOptions && activeView !== 'all' && (
          <div className="flex items-center gap-2 py-2 border-t border-slate-100 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 shrink-0">
              Isolate Module:
            </span>
            {subOptions.map((opt) => {
              const selected = subSections[activeView] === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setSubSection(
                      activeView,
                      opt.id as SubSectionState[typeof activeView]
                    )
                  }
                  className={`px-2.5 py-1 rounded-md text-xs transition shrink-0 ${
                    selected
                      ? 'bg-red-600 text-white font-semibold shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </nav>
  );
}
