import { useMemo } from 'react';
import { Pillar1Regime } from './pillars/p1-regime';
import { Pillar2RiskGauge } from './pillars/p2-risk-gauge';
import { Pillar3HouseView } from './pillars/p3-house-view';
import { Pillar4FxHedge } from './pillars/p4-fx-hedge';
import { Pillar5Scenarios } from './pillars/p5-scenarios';
import { BriefModal } from './shared/BriefModal';
import { ExecutiveHeader } from './shared/ExecutiveHeader';
import { NavigationBar } from './shared/NavigationBar';
import { Toast } from './shared/Toast';
import { deriveCioModels, useCioStore } from './store/cioStore';

export function App() {
  const activeView = useCioStore((s) => s.activeView);
  const regimeIndicatorOverrides = useCioStore((s) => s.regimeIndicatorOverrides);
  const riskIndicatorOverrides = useCioStore((s) => s.riskIndicatorOverrides);
  const houseViewIndicatorOverrides = useCioStore((s) => s.houseViewIndicatorOverrides);
  const activeRiskEpisodeId = useCioStore((s) => s.activeRiskEpisodeId);
  const fx = useCioStore((s) => s.fx);
  const oisCurveOverrides = useCioStore((s) => s.oisCurveOverrides);
  const activeTenor = useCioStore((s) => s.activeTenor);
  const pcSdlRateMode = useCioStore((s) => s.pcSdlRateMode);
  const scenarios = useCioStore((s) => s.scenarios);
  const assetOverrides = useCioStore((s) => s.assetOverrides);

  const derived = useMemo(
    () =>
      deriveCioModels({
        regimeIndicatorOverrides,
        riskIndicatorOverrides,
        houseViewIndicatorOverrides,
        activeRiskEpisodeId,
        fx,
        oisCurveOverrides,
        activeTenor,
        pcSdlRateMode,
        scenarios,
        assetOverrides,
      }),
    [
      regimeIndicatorOverrides,
      riskIndicatorOverrides,
      houseViewIndicatorOverrides,
      activeRiskEpisodeId,
      fx,
      oisCurveOverrides,
      activeTenor,
      pcSdlRateMode,
      scenarios,
      assetOverrides,
    ]
  );

  const showP1 = activeView === 'all' || activeView === 'p1';
  const showP2 = activeView === 'all' || activeView === 'p2';
  const showP3 = activeView === 'all' || activeView === 'p3';
  const showP4 = activeView === 'all' || activeView === 'p4';
  const showP5 = activeView === 'all' || activeView === 'p5';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="sticky top-0 z-30">
        <ExecutiveHeader derived={derived} />
        <NavigationBar />
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {(showP1 || showP2) && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {showP1 && (
              <div className={showP2 ? 'lg:col-span-6' : 'lg:col-span-12'}>
                <Pillar1Regime regime={derived.regime} />
              </div>
            )}
            {showP2 && (
              <div className={showP1 ? 'lg:col-span-6' : 'lg:col-span-12'}>
                <Pillar2RiskGauge
                  crisis={derived.crisis}
                  roro={derived.roro}
                  riskPosture={derived.riskPosture}
                  riskMatrix={derived.riskMatrix}
                  riskEpisodes={derived.riskEpisodes}
                />
              </div>
            )}
          </section>
        )}

        {showP3 && (
          <Pillar3HouseView rows={derived.houseViewRows} fxState={derived.fxState} />
        )}

        {showP4 && (
          <Pillar4FxHedge
            fxState={derived.fxState}
            hedgedYieldRows={derived.hedgedYieldRows}
          />
        )}

        {showP5 && <Pillar5Scenarios scenarioMetrics={derived.scenarioMetrics} />}
      </main>

      <BriefModal derived={derived} />
      <Toast />
    </div>
  );
}

export default App;
