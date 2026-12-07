import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FX, DEFAULT_SCENARIO_PROBS } from '../data/baselineDec2026';
import { generateCioBriefMarkdown } from '../shared/BriefModal';
import { deriveCioModels, useCioStore } from './cioStore';

describe('Cross-Pillar Integration (Zustand Store + Derived Models + CIO Brief)', () => {
  beforeEach(() => {
    useCioStore.setState({
      regimeIndicatorOverrides: {},
      riskIndicatorOverrides: {},
      activeRiskEpisodeId: null,
      fx: { ...DEFAULT_FX },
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

  it('propagates Pillar 4 SOFR to SGD Carry Watch & P3/P4 yields while P4 basisBps drives P2 USD/SGD Funding Stress', () => {
    const baseDerived = deriveCioModels(useCioStore.getState());
    expect(baseDerived.fxState.usdSgd.exactReturnPct).toBeCloseTo(-2.4055, 3);
    expect(baseDerived.crisis.score).toBe(34);
    expect(baseDerived.crisis.band).toBe('Low Stress');
    expect(baseDerived.roro.score).toBe(55);
    expect(baseDerived.regime.liquidityRealRatesScore).toBe(44);

    const baseIg = baseDerived.houseViewRows.find((r) => r.asset.id === 'cr-ig')!;
    expect(baseIg.hedgedYield!.beatsSg10y).toBe(true);
    expect(baseIg.hedgedYield!.pickupVsSg10yBps).toBeGreaterThan(120);

    // Move Pillar 4 SOFR slider to 5.50%: updates SGD Carry Watch + P3/P4 hedged yields without falsely triggering Systemic Crisis
    useCioStore.getState().setFxParam('sofr', 5.5);
    const updated = deriveCioModels(useCioStore.getState());
    expect(updated.fxState.usdSgd.exactReturnPct).toBeCloseTo(-3.8578, 3);
    expect(updated.crisis.sgdCarryWatch.valueText).toBe('-3.86%');
    expect(updated.crisis.sgdCarryWatch.tone).toBe('rose');
    expect(updated.crisis.score).toBe(34);

    // Pillar 3 US IG Credit SGD-hedged yield & bps pickup recalculate live
    const updatedIg = updated.houseViewRows.find((r) => r.asset.id === 'cr-ig')!;
    expect(updatedIg.hedgedYield!.hedgedYieldPct).toBeCloseTo(5.92 - 3.8578, 2);
    expect(updatedIg.hedgedYield!.pickupVsSg10yBps).toBeLessThan(0);
    expect(updatedIg.hedgedYield!.beatsSg10y).toBe(false);

    // Pillar 4 chart rows match Pillar 3
    const chartIg = updated.hedgedYieldRows.find((r) => r.assetId === 'cr-ig')!;
    expect(chartIg.hedgedYieldPct).toBeCloseTo(updatedIg.hedgedYield!.hedgedYieldPct, 4);

    // Moving Pillar 4 Cross-Currency Basis negative (-65 bps USD funding squeeze) spikes Pillar 2 Funding Stress & Crisis Score
    useCioStore.getState().setFxParam('basisBps', -65);
    const basisShocked = deriveCioModels(useCioStore.getState());
    const fundingTw = basisShocked.crisis.tripwires.find(
      (t) => t.id === 'usd-sgd-funding'
    )!;
    expect(fundingTw.tone).toBe('rose');
    expect(basisShocked.crisis.score).toBeGreaterThan(34);

    // Moving Pillar 4 SORA keeps Pillar 1 sg-sora completely independent
    useCioStore.getState().setFxParam('sora', 3.25);
    const afterSoraMove = deriveCioModels(useCioStore.getState());
    const p1Sora = afterSoraMove.regime.subScores
      .find((s) => s.id === 'liquidityRealRates')!
      .indicators.find((i) => i.def.id === 'sg-sora')!;
    expect(p1Sora.value).toBe(1.43);
    expect(afterSoraMove.regime.liquidityRealRatesScore).toBe(44);
  });

  it('wires Pillar 2 Stress & RORO Appetite live into Pillar 3 M_Regime & T_Momentum while keeping Pillar 1 independent', () => {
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

    // Pillar 3 US Equities drops on BOTH M_Regime (Crisis Stress) and T_Momentum (RORO)
    const shockedUsEq = shocked.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    expect(shockedUsEq.factors.macro).toBeLessThan(baseUsEq.factors.macro);
    expect(shockedUsEq.factors.momentum).toBeLessThan(baseUsEq.factors.momentum);
    expect(shockedUsEq.modelStance).toBeLessThan(baseUsEq.modelStance);

    // Pillar 3 SG 10Y SGS safe-haven improves on both macro and momentum
    const shockedSgGov = shocked.houseViewRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(shockedSgGov.factors.macro).toBeGreaterThan(baseSgGov.factors.macro);
    expect(shockedSgGov.factors.momentum).toBeGreaterThan(baseSgGov.factors.momentum);

    // Pillar 1 us-hy-oas stays completely independent of Pillar 2's 880 bps shock
    const p1Hy = shocked.regime.subScores
      .find((s) => s.id === 'liquidityRealRates')!
      .indicators.find((i) => i.def.id === 'us-hy-oas')!;
    expect(p1Hy.value).toBe(368);

    // CIO Brief Markdown reflects live Pillar 2 Stress, RORO, and active Risk Overrides
    const md = generateCioBriefMarkdown(shocked, shockedState.scenarios, shockedState.fx);
    expect(md).toContain('Systemic Stress Index (2A):');
    expect(md).toContain('Cross-Asset RORO Appetite (2B):');
    expect(md).toContain('Deep Risk-Off');
    expect(md).toContain('Active Pillar 2 Risk Overrides:');
  });

  it('propagates Pillar 1 actual indicator shocks to Quadrant, Pillar 3 Macro factors, and CIO Brief', () => {
    const store = useCioStore.getState();
    const baseDerived = deriveCioModels(store);
    const baseUsEq = baseDerived.houseViewRows.find((r) => r.asset.id === 'eq-us')!;

    store.setRegimeIndicator('us-pmi', 44.0);
    store.setRegimeIndicator('sg-gdp', -1.0);
    store.setRegimeIndicator('us-core-pce', 2.0);
    store.setRegimeIndicator('policy-bias', -85);

    const shockedState = useCioStore.getState();
    const shocked = deriveCioModels(shockedState);
    expect(shocked.regime.macroGrowthScore).toBeLessThan(45);
    expect(shocked.regime.activeRegime).toBe('Slowdown');
    expect(shocked.regime.hasOverrides).toBe(true);
    expect(shocked.regime.overrideCount).toBe(4);

    const shockedUsEq = shocked.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    expect(shockedUsEq.factors.macro).toBeLessThan(baseUsEq.factors.macro);

    const md = generateCioBriefMarkdown(shocked, shockedState.scenarios, shockedState.fx);
    expect(md).toContain('3-Year Regime Trajectory:');
    expect(md).toContain('3Y Ago');
    expect(md).toContain('Active Pillar 1 What-If Shocks:');
    expect(md).toContain('US PMI: 44.0');
  });

  it('tracks CIO 5-dot override separately from Model Baseline, logs to Audit Log, and updates Brief Markdown', () => {
    const store = useCioStore.getState();

    store.setAssetTactical('eq-us', 4);
    store.setFxParam('sofr', 5.5);
    store.setScenarioProb('downside', 75);

    const state = useCioStore.getState();
    expect(state.scenarios.base + state.scenarios.upside + state.scenarios.downside).toBe(100);
    expect(state.scenarios.downside).toBe(75);

    expect(state.auditLog).toHaveLength(1);
    expect(state.auditLog[0]).toMatchObject({
      assetId: 'eq-us',
      priorStance: 3,
      newStance: 4,
      modelBaseline: 3,
      action: 'override',
    });

    const derived = deriveCioModels(state);
    const usEq = derived.houseViewRows.find((r) => r.asset.id === 'eq-us')!;
    expect(usEq.isOverridden).toBe(true);
    expect(usEq.effectiveStance).toBe(4);
    expect(usEq.scenarioMetric!.expectedReturnPct).toBeLessThan(0);
    expect(usEq.scenarioMetric!.signFlipped).toBe(true);

    const md = generateCioBriefMarkdown(derived, state.scenarios, state.fx);
    expect(md).toContain('**US Equities** — Tactical: Strong OW (CIO Override vs. Model');
    expect(md).toContain('SOFR 5.50%');
    expect(md).toContain('-3.86% p.a.');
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
});
