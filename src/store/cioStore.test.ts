import { beforeEach, describe, expect, it } from 'vitest';
import {
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
} from '../data/baselineDec2026';
import { BASELINE_LIQUIDITY_SCORE } from '../pillars/p1-regime/model';
import {
  BASELINE_CRISIS_SCORE,
  BASELINE_RORO_SCORE,
} from '../pillars/p2-risk-gauge/model';
import { buildQuickCurveShockOverrides } from '../pillars/p4-fx-hedge/model';
import { generateCioBriefMarkdown } from '../shared/BriefModal';
import { deriveCioModels, useCioStore } from './cioStore';

describe('Cross-Pillar Integration (Zustand Store + Derived Models + CIO Brief)', () => {
  beforeEach(() => {
    const defaultAssetOverrides = Object.fromEntries(
      BASELINE_ASSETS.map((a) => [
        a.id,
        {
          tacticalOverride: null,
          strategic: a.defaultStrategic,
          driver: a.defaultDriver,
          mom: a.defaultMom,
        },
      ])
    );
    useCioStore.setState({
      regimeIndicatorOverrides: {},
      riskIndicatorOverrides: {},
      houseViewIndicatorOverrides: {},
      assetOverrides: defaultAssetOverrides,
      activeRiskEpisodeId: null,
      fx: { ...DEFAULT_FX },
      oisCurveOverrides: {},
      activeTenor: '1Y',
      showLinearBreakdown: false,
      scenarios: { ...DEFAULT_SCENARIO_PROBS },
      auditLog: [],
      snapshots: [],
      activeView: 'all',
      sleeveFilter: 'all',
      subSections: {
        p1: 'all',
        p2: 'all',
        p3: 'all',
        p4: 'all',
        p5: 'all',
      },
    });
    useCioStore.getState().resetFx();
    useCioStore.getState().resetRegime();
    useCioStore.getState().resetRiskGauge();
    useCioStore.getState().resetScenarios();
  });

  it('propagates Pillar 4 4B OIS & basis edits to Pillar 2A Funding Stress, Carry Watch, and Pillar 3 floating/hedged yields', () => {
    const baseDerived = deriveCioModels(useCioStore.getState());
    // Live Dec 11, 2026 Market OIS 1Y baseline: SOFR 4.49%, SORA 1.77%, basis -12 bps -> -2.7180% (-352 pips)
    expect(baseDerived.fxState.usdSgd.exactReturnPct).toBeCloseTo(-2.7180, 3);
    expect(baseDerived.crisis.score).toBe(BASELINE_CRISIS_SCORE);
    expect(baseDerived.crisis.score).toBe(21);
    expect(baseDerived.crisis.band).toBe('Low Stress');
    expect(baseDerived.roro.score).toBe(BASELINE_RORO_SCORE);
    expect(baseDerived.regime.liquidityRealRatesScore).toBe(BASELINE_LIQUIDITY_SCORE);

    const baseIg = baseDerived.houseViewRows.find((r) => r.asset.id === 'cr-ig')!;
    expect(baseIg.hedgedYield!.beatsSg10y).toBe(true);
    expect(baseIg.hedgedYield!.pickupVsSg10yBps).toBeGreaterThan(70);

    // Raise Pillar 4B SOFR OIS above live curve: updates Carry Watch + P3/P4 multiplicative hedged yields without triggering Systemic Crisis
    useCioStore.getState().importOisQuotes({
      'sofr-1m': 5.76,
      'sofr-3m': 5.85,
      'sofr-6m': 5.95,
      'sofr-1y': 6.08,
    });
    const updated = deriveCioModels(useCioStore.getState());
    expect(updated.fxState.spotSofrPct).toBeCloseTo(5.76, 2);
    // (1 + 0.0177 - 0.0012) / (1 + 0.0608) - 1 = -4.1761%
    expect(updated.fxState.usdSgd.exactReturnPct).toBeCloseTo(-4.1761, 3);
    expect(updated.crisis.sgdCarryWatch.valueText).toBe('-4.18%');
    expect(updated.crisis.sgdCarryWatch.tone).toBe('rose');
    expect(updated.crisis.score).toBe(BASELINE_CRISIS_SCORE);

    // Pillar 3 US IG Credit exact multiplicative SGD-hedged yield & bps pickup recalculate live
    const updatedIg = updated.houseViewRows.find((r) => r.asset.id === 'cr-ig')!;
    const expectedIgHedged =
      ((1 + 0.0594) * (1 + updated.fxState.usdSgd.exactReturnPct / 100) - 1) * 100;
    expect(updatedIg.hedgedYield!.hedgedYieldPct).toBeCloseTo(expectedIgHedged, 4);
    expect(updatedIg.hedgedYield!.pickupVsSg10yBps).toBeLessThan(0);
    expect(updatedIg.hedgedYield!.beatsSg10y).toBe(false);

    // Pillar 3 floating Senior Direct Lending local yield responds live to tenor-matched 4B 1Y SOFR (6.08% + 500 bps)
    const updatedPc = updated.houseViewRows.find((r) => r.asset.id === 'pc-sdl')!;
    expect(updatedPc.effectiveLocalYield).toBeCloseTo(11.08, 2);

    // Pillar 4 chart rows match Pillar 3
    const chartIg = updated.hedgedYieldRows.find((r) => r.assetId === 'cr-ig')!;
    expect(chartIg.hedgedYieldPct).toBeCloseTo(updatedIg.hedgedYield!.hedgedYieldPct, 4);

    // Widening Pillar 4B 1Y USD/SGD cross-currency basis to -77 bps (-65 bps squeeze vs -12 bps baseline) spikes Pillar 2A Funding Stress & Crisis Score
    useCioStore.getState().setOisQuote('usd-basis-1y', -77);
    const basisShocked = deriveCioModels(useCioStore.getState());
    expect(basisShocked.fxState.activeUsdBasisDeltaBps).toBe(-65);
    const fundingTw = basisShocked.crisis.tripwires.find(
      (t) => t.id === 'usd-sgd-funding'
    )!;
    expect(fundingTw.tone).toBe('rose');
    expect(basisShocked.crisis.score).toBeGreaterThan(BASELINE_CRISIS_SCORE);

    // Quick shock Fed -50 bps (0.55x SORA) updates 4B SOFR & SORA + P3 floating PC AND canonically syncs Pillar 1 sg-sora by delta (-28 bps: 1.43% -> 1.15%)
    useCioStore.getState().resetFx();
    useCioStore.getState().importOisQuotes(buildQuickCurveShockOverrides('fed-cut-50'));
    const afterFedCut = deriveCioModels(useCioStore.getState());
    expect(afterFedCut.fxState.spotSofrPct).toBeCloseTo(3.74, 2);
    expect(afterFedCut.fxState.spotSoraPct).toBeCloseTo(1.39, 2);
    const fedCutPc = afterFedCut.houseViewRows.find((r) => r.asset.id === 'pc-sdl')!;
    expect(fedCutPc.effectiveLocalYield).toBeCloseTo(8.99, 2); // 1Y SOFR 3.99% + 500 bps
    const p1Sora = afterFedCut.regime.subScores
      .find((s) => s.id === 'liquidityRealRates')!
      .indicators.find((i) => i.def.id === 'sg-sora')!;
    expect(p1Sora.value).toBeCloseTo(1.15, 2);
    useCioStore.getState().resetFx();
    const afterFxReset = deriveCioModels(useCioStore.getState());
    const p1SoraReset = afterFxReset.regime.subScores
      .find((s) => s.id === 'liquidityRealRates')!
      .indicators.find((i) => i.def.id === 'sg-sora')!;
    expect(p1SoraReset.value).toBeCloseTo(1.43, 2);
  });

  it('wires Pillar 2 Stress & RORO Appetite live into Pillar 3 M_Regime & T_Momentum and canonically syncs shared series on episode replay', () => {
    const store = useCioStore.getState();
    const baseDerived = deriveCioModels(store);
    const baseUsEq = baseDerived.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    const baseSgGov = baseDerived.houseViewRows.find((r) => r.asset.id === 'fi-sg')!;

    // Replay Mar 2020 COVID shock in Pillar 2
    store.applyRiskEpisodePreset('mar-2020');
    const shockedState = useCioStore.getState();
    const shocked = deriveCioModels(shockedState);

    expect(shocked.crisis.band).toBe('Systemic Crisis');
    expect(shocked.roro.regimeLabel).toBe('Deep Risk-Off');
    expect(shocked.riskMatrix.find((r) => r.id === 'mx-us')?.crisisOverridden).toBe(true);

    // Pillar 3 US Equities drops on M_Regime (Crisis Stress) & pins T_Momentum at -2.0 floor (and drops sharply vs Risk-On Dec 2025)
    const shockedUsEq = shocked.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    expect(shockedUsEq.factors.macro).toBeLessThan(baseUsEq.factors.macro);
    expect(shockedUsEq.factors.momentum).toBeLessThanOrEqual(baseUsEq.factors.momentum);
    expect(shockedUsEq.factors.momentum).toBe(-2);
    expect(shockedUsEq.modelStance).toBeLessThan(baseUsEq.modelStance);

    // Verify constructive Risk-On episode (dec-2025) lifts T_Momentum strictly above Mar 2020 Deep Risk-Off
    store.applyRiskEpisodePreset('dec-2025');
    const riskOnUsEq = deriveCioModels(useCioStore.getState()).houseViewRows.find(
      (r) => r.asset.id === 'eq-us'
    )!;
    expect(riskOnUsEq.factors.momentum).toBeGreaterThan(shockedUsEq.factors.momentum);
    // Re-apply mar-2020 for remainder of test
    store.applyRiskEpisodePreset('mar-2020');

    // Under P0-4 regime-conditional stock-bond correlation:
    // At Dec 5 sticky-inflation baseline (inflationPolicyScore < 35), crisis stress penalizes duration;
    // when disinflationary macro (Mar 2020 Core PCE 1.7%, SG CPI 0.0%) is also active, SG 10Y SGS acts as a safe-haven ballast!
    const shockedSgGovInfl = shocked.houseViewRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(shockedSgGovInfl.factors.macro).toBeLessThan(baseSgGov.factors.macro);

    const disinflDerived = deriveCioModels({
      ...shockedState,
      regimeIndicatorOverrides: {
        ...shockedState.regimeIndicatorOverrides,
        'us-core-pce': 1.7,
        'us-infl-impulse': -0.8,
        'sg-core-cpi': 0.0,
      },
    });
    const disinflSgGov = disinflDerived.houseViewRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(disinflSgGov.factors.macro).toBeGreaterThan(baseSgGov.factors.macro);
    expect(disinflSgGov.factors.momentum).toBeGreaterThan(baseSgGov.factors.momentum);

    // Canonical P0-7 sync: Mar 2020 episode's 880 bps HY OAS & SPX -22.5% vs 200D sync atomically into P1 & P3
    const p1Hy = shocked.regime.subScores
      .find((s) => s.id === 'liquidityRealRates')!
      .indicators.find((i) => i.def.id === 'us-hy-oas')!;
    expect(p1Hy.value).toBe(880);
    expect(shockedState.houseViewIndicatorOverrides['hy-oas']).toBe(880);
    expect(shockedState.houseViewIndicatorOverrides['us-spx-200d']).toBe(
      shockedState.riskIndicatorOverrides['spx-200d']
    );

    // CIO Brief Markdown reflects live Pillar 2 Stress, RORO, 2C Matrix Crisis Gate, Episode Replay, and active Risk Overrides
    const md = generateCioBriefMarkdown(
      shocked,
      shockedState.scenarios,
      shockedState.fx,
      shockedState.auditLog,
      shockedState.activeRiskEpisodeId
    );
    expect(md).toContain('Systemic Stress Index (2A):');
    expect(md).toContain('Cross-Asset RORO Appetite (2B):');
    expect(md).toContain('Deep Risk-Off');
    expect(md).toContain('Active 02 Risk Overrides:');
    expect(md).toContain('2C Dynamic Sleeve Risk Matrix (Crisis Gate Active)');
    expect(md).toContain('Active Historical Risk Replay:');

    // Resetting risk gauge cleanly clears synced shared overrides in P1 & P3
    useCioStore.getState().resetRiskGauge();
    expect(useCioStore.getState().regimeIndicatorOverrides['us-hy-oas']).toBeUndefined();
    expect(useCioStore.getState().houseViewIndicatorOverrides['hy-oas']).toBeUndefined();
  });

  it('propagates Pillar 1 actual indicator shocks to Quadrant, Pillar 3 Macro & SG Real Yield, and CIO Brief', () => {
    const store = useCioStore.getState();
    const baseDerived = deriveCioModels(store);
    const baseUsEq = baseDerived.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    const baseSgGov = baseDerived.houseViewRows.find((r) => r.asset.id === 'fi-sg')!;

    // At Dec 5 baseline, M_Regime drivers reflect pure neutral-centered scores with zero What-If shift flag
    for (const row of baseDerived.houseViewRows) {
      for (const driver of row.factorBreakdowns.macro.macroDrivers ?? []) {
        expect(driver.isShifted).toBe(false);
      }
    }

    store.setRegimeIndicator('global-pmi', 46.5);
    store.setRegimeIndicator('us-pmi', 44.0);
    store.setRegimeIndicator('us-cfnai', -0.9);
    store.setRegimeIndicator('sg-sipmm-pmi', 47.5);
    store.setRegimeIndicator('us-core-pce', 1.6);
    store.setRegimeIndicator('us-infl-impulse', -1.2);
    store.setRegimeIndicator('sg-core-cpi', 1.2);

    const shockedState = useCioStore.getState();
    const shocked = deriveCioModels(shockedState);
    expect(shocked.regime.macroGrowthScore).toBeLessThan(35);
    expect(shocked.regime.activeRegime).toBe('Slowdown');
    expect(shocked.regime.hasOverrides).toBe(true);
    expect(shocked.regime.overrideCount).toBe(7);

    const shockedUsEq = shocked.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    expect(shockedUsEq.factors.macro).toBeLessThan(baseUsEq.factors.macro);

    // Lowering Pillar 1 sg-core-cpi (1.9% -> 1.2%) lifts fi-sg live-derived SG 10Y Real Yield Valuation
    const shockedSgGov = shocked.houseViewRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(shockedSgGov.factors.valuation).toBeGreaterThan(baseSgGov.factors.valuation);

    const md = generateCioBriefMarkdown(shocked, shockedState.scenarios, shockedState.fx);
    expect(md).toContain('3-Year Regime Trajectory:');
    expect(md).toContain('3Y Ago');
    expect(md).toContain('Active 01 Macro What-If Shocks:');
    expect(md).toContain('US PMI: 44.0');
  });

  it('tracks CIO 5-dot override separately from Model Baseline, logs to Audit Log, and updates Brief Markdown', () => {
    const store = useCioStore.getState();

    store.setAssetTactical('eq-us', 4);
    store.importOisQuotes({
      'sofr-1m': 5.76,
      'sofr-3m': 5.85,
      'sofr-6m': 5.95,
      'sofr-1y': 6.08,
    });
    store.setScenarioProb('downside', 75);

    const state = useCioStore.getState();
    expect(state.scenarios.base + state.scenarios.upside + state.scenarios.downside).toBe(100);
    expect(state.scenarios.downside).toBe(75);

    expect(state.auditLog).toHaveLength(1);
    expect(state.auditLog[0]).toMatchObject({
      assetId: 'eq-us',
      priorStance: 2,
      newStance: 4,
      modelBaseline: 2,
      action: 'override',
    });

    const derived = deriveCioModels(state);
    const usEq = derived.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    expect(usEq.isOverridden).toBe(true);
    expect(usEq.effectiveStance).toBe(4);
    expect(usEq.scenarioMetric!.expectedReturnPct).toBeLessThan(0);
    expect(usEq.scenarioMetric!.signFlipped).toBe(true);

    const md = generateCioBriefMarkdown(
      derived,
      state.scenarios,
      state.fx,
      state.auditLog,
      state.activeRiskEpisodeId
    );
    expect(md).toContain('**US Equities** — Tactical: Strong OW (CIO Override vs. Model');
    expect(md).toContain('Snapshot As Of: Dec 11, 2026');
    expect(md).toContain('Ref SOFR 5.76%');
    expect(md).toContain('-4.18% p.a.');
    expect(md).toContain('MAS S$NEER Band & Dynamic Hedge Policy:');
    expect(md).toContain('10Y FX Roll-Risk Disclosure:');
    expect(md).toContain('Portfolio Active-Tilt Balance:');
    expect(md).toContain('[SIGN FLIP]');
    expect(md).toContain('[2.18% SGD Base Benchmark]');
    expect(md).toContain('12M E[R] Currency Basis Footnote:');
    expect(md).toContain('## 5. Conviction Audit Log (1 recorded event)');
    expect(md).toContain('**Downside Risk (75%)');
    expect(md).toContain('Sum = 100%');

    useCioStore.getState().resetAssetToModel('eq-us');
    const afterReset = deriveCioModels(useCioStore.getState());
    const usEqAfter = afterReset.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    expect(usEqAfter.isOverridden).toBe(false);
    expect(useCioStore.getState().auditLog).toHaveLength(2);
  });

  it('saves and restores snapshots cleanly (including Pillar 1 & Pillar 2 overrides) and toggles sub-sections', () => {
    const store = useCioStore.getState();
    store.setFxParam('sofr', 4.75);
    store.setRegimeIndicator('us-pmi', 50.2);
    store.setRiskIndicator('vix', 31.0);
    store.setRiskIndicator('aud-jpy-3m', -7.5);
    store.saveSnapshot();

    const snapId = useCioStore.getState().snapshots[0].id;
    store.setFxParam('sofr', 2.5);
    store.resetRegime();
    store.resetRiskGauge();
    expect(useCioStore.getState().fx.sofr).toBe(2.5);
    expect(useCioStore.getState().regimeIndicatorOverrides).toEqual({});
    expect(useCioStore.getState().riskIndicatorOverrides).toEqual({});

    useCioStore.getState().restoreSnapshot(snapId);
    expect(useCioStore.getState().fx.sofr).toBe(4.75);
    expect(useCioStore.getState().regimeIndicatorOverrides['us-pmi']).toBe(50.2);
    expect(useCioStore.getState().riskIndicatorOverrides.vix).toBe(31.0);
    expect(useCioStore.getState().riskIndicatorOverrides['aud-jpy-3m']).toBe(-7.5);

    useCioStore.getState().setActiveView('p2');
    useCioStore.getState().setSubSection('p2', 'roro');
    expect(useCioStore.getState().activeView).toBe('p2');
    expect(useCioStore.getState().subSections.p2).toBe('roro');
  });

  it('persists Pillar 3 indicator What-Ifs, syncs live yields to Pillar 4, restores via snapshots, and updates Brief Markdown', () => {
    const store = useCioStore.getState();
    store.setHouseViewIndicator('ig-yield', 6.4);
    store.setHouseViewIndicator('pc-icr', 1.3);
    store.importHouseViewIndicators({ 'cn-fwd-pe': 9.2 });

    const state = useCioStore.getState();
    const derived = deriveCioModels(state);

    const igRow = derived.houseViewRows.find((r) => r.asset.id === 'cr-ig')!;
    const p4IgRow = derived.hedgedYieldRows.find((r) => r.assetId === 'cr-ig')!;
    expect(igRow.effectiveLocalYield).toBeCloseTo(6.4, 2);
    expect(p4IgRow.localYieldPct).toBeCloseTo(6.4, 2);
    expect(p4IgRow.hedgedYieldPct).toBeCloseTo(igRow.hedgedYield!.hedgedYieldPct, 4);

    const cnRow = derived.houseViewRows.find((r) => r.asset.id === 'eq-china')!;
    expect(cnRow.dynamicMetricLabel).toContain('9.2x');
    expect(cnRow.hasIndicatorOverrides).toBe(true);

    const md = generateCioBriefMarkdown(derived, state.scenarios, state.fx);
    expect(md).toContain('Active 03 House View Indicator What-Ifs:');
    expect(md).toContain('IG Yield: 6.40%');
    expect(md).toContain('Borrower ICR: 1.30x');

    // Save snapshot -> reset -> restore verifies Pillar 3 overrides round-trip cleanly
    store.saveSnapshot();
    const snapId = useCioStore.getState().snapshots[0].id;
    store.resetHouseViewIndicators();
    expect(useCioStore.getState().houseViewIndicatorOverrides).toEqual({});

    useCioStore.getState().restoreSnapshot(snapId);
    expect(useCioStore.getState().houseViewIndicatorOverrides['ig-yield']).toBe(6.4);
    expect(useCioStore.getState().houseViewIndicatorOverrides['pc-icr']).toBe(1.3);
  });

  it('syncs direct Pillar 4 OIS overrides, activeTenor, 12M trend, snapshots, and CIO Brief across pillars', () => {
    const store = useCioStore.getState();
    const baseDerived = deriveCioModels(store);
    expect(baseDerived.fxState.activeTenor).toBe('1Y');
    expect(baseDerived.fxState.usdExecution.recommendation).toBe('Roll 3M Forward');
    expect(baseDerived.fxState.audExecution.recommendation).toBe('Lock 1Y Forward');
    expect(baseDerived.fxState.usdMonthlyTrend.points).toHaveLength(12);

    // Edit 1Y SOFR & AONIA OIS directly (zero O/N bootstrapping) and switch active tenor to 3M
    store.setOisQuote('sofr-1y', 4.95);
    store.importOisQuotes({ 'rba-1y': 5.35 });
    store.setFxTenor('3M');

    const shockedState = useCioStore.getState();
    const shocked = deriveCioModels(shockedState);
    expect(shocked.fxState.activeTenor).toBe('3M');
    expect(shocked.fxState.oisOverrideCount).toBe(2);
    // 1M & 3M USD OIS remain untouched when only sofr-1y is overridden
    expect(shocked.fxState.usdSgd.tenor).toBe('3M');
    expect(shocked.fxState.usdSgd.foreignRatePct).toBeCloseTo(4.32, 4);
    expect(shocked.fxState.usdExecution.recommendation).toBe('Roll 3M Forward');
    expect(shocked.fxState.audExecution.recommendation).toBe('Roll 3M Forward');

    // Dec 26 live monthly trend endpoint matches live 1Y override
    const dec1y = shocked.fxState.usdMonthlyTrend.points[11].ratesByTenor['1Y'];
    expect(dec1y.foreignOisPct).toBeCloseTo(4.95, 4);

    // Pillar 2 SGD Carry Watch & Pillar 3 IG hedged yield reflect active 3M tenor live
    expect(shocked.crisis.sgdCarryWatch.hedgeReturnPct).toBeCloseTo(
      shocked.fxState.usdSgd.exactReturnPct,
      4
    );
    const igRow = shocked.houseViewRows.find((r) => r.asset.id === 'cr-ig')!;
    expect(igRow.hedgedYield!.activeTenor).toBe('3M');

    // Brief Markdown reflects active 3M tenor, curve table, 12M trend, OIS overrides, and Roll 3M Forward guidance
    const md = generateCioBriefMarkdown(shocked, shockedState.scenarios, shockedState.fx);
    expect(md).toContain('Active Tenor: 3M');
    expect(md).toContain('3M (Active)');
    expect(md).toContain('**Roll 3M Forward**');
    expect(md).toContain('12M Monthly Hedge Cost Trend');
    expect(md).toContain('Active 04 FX Hedge OIS Overrides');

    // Snapshot round-trip preserves activeTenor & oisCurveOverrides
    store.saveSnapshot();
    const snapId = useCioStore.getState().snapshots[0].id;
    store.resetFx();
    expect(useCioStore.getState().activeTenor).toBe('1Y');
    expect(useCioStore.getState().oisCurveOverrides).toEqual({});

    useCioStore.getState().restoreSnapshot(snapId);
    expect(useCioStore.getState().activeTenor).toBe('3M');
    expect(useCioStore.getState().oisCurveOverrides['sofr-1y']).toBe(4.95);
    expect(useCioStore.getState().oisCurveOverrides['rba-1y']).toBe(5.35);
  });

  it('wires live Pillar 3 P/E and Pillar 1 Real TIPS overrides into Pillar 2C dynamic valuation matrix', () => {
    const store = useCioStore.getState();
    const baseMatrix = deriveCioModels(store).riskMatrix;
    const baseUs = baseMatrix.find((r) => r.id === 'mx-us')!;
    const baseGov = baseMatrix.find((r) => r.id === 'mx-gov')!;
    expect(baseUs.valuationLabel).toContain('16.6x');
    expect(baseUs.valuationBucket).toBe('Cheap');
    expect(baseGov.valuationLabel).toContain('2.78%');
    expect(baseGov.valuationBucket).toBe('Cheap');

    // Push US Fwd P/E to rich 23.5x in Pillar 3 and US 10Y Real TIPS down to 0.40% in Pillar 1
    store.setHouseViewIndicator('us-fwd-pe', 23.5);
    store.setRegimeIndicator('us-10y-real', 0.4);

    const updatedMatrix = deriveCioModels(useCioStore.getState()).riskMatrix;
    const updatedUs = updatedMatrix.find((r) => r.id === 'mx-us')!;
    const updatedGov = updatedMatrix.find((r) => r.id === 'mx-gov')!;
    expect(updatedUs.valuationLabel).toContain('23.5x');
    expect(updatedUs.valuationBucket).toBe('Rich');
    expect(updatedUs.valuationPercentile).toBeGreaterThan(baseUs.valuationPercentile);

    expect(updatedGov.valuationLabel).toContain('0.40%');
    expect(updatedGov.valuationBucket).toBe('Rich');
    expect(updatedGov.valuationPercentile).toBeGreaterThan(baseGov.valuationPercentile);
  });

  it('enforces canonical bidirectional sync across all 10 shared series and clamps out-of-range store imports (P0-7, P1-8)', () => {
    const store = useCioStore.getState();

    // 1. P1 -> P3 earnings & real yield sync
    store.setRegimeIndicator('sp500-ntm-eps', -8.0);
    store.setRegimeIndicator('sp500-eps-rev', -12.0);
    store.setRegimeIndicator('apxj-eps-rev', -10.0);
    store.setRegimeIndicator('us-10y-real', 1.1);
    let st = useCioStore.getState();
    expect(st.houseViewIndicatorOverrides['us-ntm-eps']).toBe(-8.0);
    expect(st.houseViewIndicatorOverrides['us-eps-rev']).toBe(-12.0);
    expect(st.houseViewIndicatorOverrides['asia-eps-rev']).toBe(-10.0);
    expect(st.houseViewIndicatorOverrides['us10y-real-tips']).toBe(1.1);

    // 2. P3 -> P1/P2 reverse sync
    store.setHouseViewIndicator('hy-oas', 620);
    store.setHouseViewIndicator('hy-oas-3m', 110);
    store.setHouseViewIndicator('us-spx-200d', -9.5);
    store.setHouseViewIndicator('asia-apxj-200d', -11.0);
    store.setHouseViewIndicator('sg-sti-200d', -6.5);
    st = useCioStore.getState();
    expect(st.regimeIndicatorOverrides['us-hy-oas']).toBe(620);
    expect(st.riskIndicatorOverrides['us-hy-oas']).toBe(620);
    expect(st.riskIndicatorOverrides['hy-oas-3m']).toBe(110);
    expect(st.riskIndicatorOverrides['spx-200d']).toBe(-9.5);
    expect(st.riskIndicatorOverrides['apxj-200d']).toBe(-11.0);
    expect(st.riskIndicatorOverrides['sti-200d']).toBe(-6.5);

    // 3. P1 sg-sora -> P4 sora-1m delta sync (+1.00%: 1.43 -> 2.43 maps 1.67 -> 2.67)
    store.setRegimeIndicator('sg-sora', 2.43);
    expect(useCioStore.getState().oisCurveOverrides['sora-1m']).toBeCloseTo(2.67, 2);

    // 4. Out-of-range imports are clamped cleanly to [def.min, def.max]
    store.importRegimeIndicators({ 'us-pmi': 999 });
    store.importRiskIndicators({ vix: 500 });
    store.importHouseViewIndicators({ 'sg10y-yield': 8.0 });
    st = useCioStore.getState();
    expect(st.regimeIndicatorOverrides['us-pmi']).toBe(68);
    expect(st.riskIndicatorOverrides.vix).toBe(85);
    expect(st.houseViewIndicatorOverrides['sg10y-yield']).toBe(5.0);
  });

  it('guards tactical overrides, preserves MoM on same-dot click/reset, logs snapshot restores, increments toastId, and prevents episode basis double-count', () => {
    const store = useCioStore.getState();
    const initialMom = store.assetOverrides['eq-us'].mom;

    // Clicking active dot or passing NaN is a no-op (preserves MoM & auditLog)
    store.setAssetTactical('eq-us', 2);
    store.setAssetTactical('eq-us', Number.NaN);
    expect(useCioStore.getState().assetOverrides['eq-us'].mom).toBe(initialMom);
    expect(useCioStore.getState().auditLog).toHaveLength(0);

    // Override -> resetAssetToModel restores defaultMom (no bogus down arrow)
    store.setAssetTactical('eq-us', 4);
    expect(useCioStore.getState().auditLog).toHaveLength(1);
    store.resetAssetToModel('eq-us');
    expect(useCioStore.getState().assetOverrides['eq-us'].mom).toBe(initialMom);
    expect(useCioStore.getState().auditLog).toHaveLength(2);

    // Save snapshot -> override -> restoreSnapshot records snapshot-restore audit entry
    store.saveSnapshot();
    const snapId = useCioStore.getState().snapshots[0].id;
    expect(snapId).toMatch(/^snap_\d+_[a-z0-9]{4}$/);
    store.setAssetTactical('eq-us', 0);
    const auditBeforeRestore = useCioStore.getState().auditLog.length;
    store.restoreSnapshot(snapId);
    const afterRestoreLog = useCioStore.getState().auditLog;
    expect(afterRestoreLog.length).toBeGreaterThan(auditBeforeRestore);
    expect(afterRestoreLog[0].action).toBe('snapshot-restore');

    // Consecutive identical toasts increment toastId cleanly
    const id1 = useCioStore.getState().toastId;
    store.showToast('Saved');
    const id2 = useCioStore.getState().toastId;
    store.showToast('Saved');
    const id3 = useCioStore.getState().toastId;
    expect(id2).toBe(id1 + 1);
    expect(id3).toBe(id2 + 1);

    // Episode replay suspends live P4 basis add-on to prevent double-counting funding stress (P2-3)
    store.setOisQuote('usd-basis-1y', -78);
    store.applyRiskEpisodePreset('mar-2020');
    const epDerived = deriveCioModels(useCioStore.getState());
    const fundingInd = epDerived.crisis.indicators.find(
      (i) => i.def.id === 'usd-sgd-funding'
    )!;
    expect(fundingInd.basisAddonBps ?? 0).toBe(0);
  });
});
