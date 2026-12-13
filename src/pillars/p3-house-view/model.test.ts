import { describe, expect, it } from 'vitest';
import {
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
} from '../../data/baselineDec2026';
import {
  HOUSE_VIEW_INDICATORS,
  type HouseViewFactorKey,
} from '../../data/houseViewIndicatorsDec2026';
import {
  BASELINE_GROWTH_SCORE,
  BASELINE_INFLATION_POLICY_SCORE,
  BASELINE_LIQUIDITY_SCORE,
  BASELINE_REGIME_OUTPUT,
} from '../p1-regime/model';
import {
  BASELINE_CRISIS_SCORE,
  BASELINE_RORO_SCORE,
} from '../p2-risk-gauge/model';
import { computeFxHedgeState } from '../p4-fx-hedge/model';
import { computeScenarioMetrics } from '../p5-scenarios/model';
import {
  computeActiveTiltSummary,
  computeFourFactorScore,
  computeHouseViewRows,
  FACTOR_WEIGHTS,
  mapScoreToFiveDot,
  NEUTRAL_P1_SCORE,
  NEUTRAL_RORO_SCORE,
  NEUTRAL_STRESS_SCORE,
  parseImportedHouseViewPayload,
  parseStrictFiniteNumber,
} from './model';

describe('Pillar 3 — CIO House View Matrix Model', () => {
  it('enforces 4-factor weights summing to 1.0', () => {
    const sum =
      FACTOR_WEIGHTS.macro +
      FACTOR_WEIGHTS.fundamentals +
      FACTOR_WEIGHTS.valuation +
      FACTOR_WEIGHTS.momentum;
    expect(sum).toBeCloseTo(1.0, 6);
  });

  it('maps 4-factor composite scores to exact 5-dot boundaries and fails safe to Neutral (2) on non-finite input', () => {
    expect(mapScoreToFiveDot(-1.01)).toBe(0);
    expect(mapScoreToFiveDot(-1.0)).toBe(1);
    expect(mapScoreToFiveDot(-0.36)).toBe(1);
    expect(mapScoreToFiveDot(-0.35)).toBe(2);
    expect(mapScoreToFiveDot(0.0)).toBe(2);
    expect(mapScoreToFiveDot(0.35)).toBe(2);
    expect(mapScoreToFiveDot(0.36)).toBe(3);
    expect(mapScoreToFiveDot(1.0)).toBe(3);
    expect(mapScoreToFiveDot(1.01)).toBe(4);
    expect(mapScoreToFiveDot(Number.NaN)).toBe(2);
    expect(mapScoreToFiveDot(Number.POSITIVE_INFINITY)).toBe(2);
    expect(mapScoreToFiveDot(Number.NEGATIVE_INFINITY)).toBe(2);
  });

  it('computes weighted 4-factor score with [-2, +2] clamping', () => {
    expect(
      computeFourFactorScore({ macro: 5, fundamentals: 5, valuation: 5, momentum: 5 })
    ).toBe(2);
    expect(
      computeFourFactorScore({ macro: -5, fundamentals: -5, valuation: -5, momentum: -5 })
    ).toBe(-2);
    expect(
      computeFourFactorScore({ macro: 1, fundamentals: 0, valuation: -1, momentum: 0.5 })
    ).toBeCloseTo(0.1, 3);
  });

  it('derives M_Regime purely from neutral centers (0.00 for every asset at P1=50/50/50 & Stress=25)', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const neutralRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: NEUTRAL_P1_SCORE,
      inflationPolicyScore: NEUTRAL_P1_SCORE,
      liquidityRealRatesScore: NEUTRAL_P1_SCORE,
      crisisScore: NEUTRAL_STRESS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });

    for (const row of neutralRows) {
      expect(row.factors.macro).toBe(0);
      for (const drv of row.factorBreakdowns.macro.macroDrivers ?? []) {
        expect(drv.contribution).toBe(0);
      }
    }
  });

  it('aligns baseline 4-factor model stances with Dec 11, 2026 quantitative defaults and tracks CIO overrides separately', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const rows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {
        'eq-us': {
          tacticalOverride: 4,
          strategic: 'OW',
          driver: 'Manual CIO bullish call',
          mom: 'up',
        },
      },
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: BASELINE_INFLATION_POLICY_SCORE,
      liquidityRealRatesScore: BASELINE_LIQUIDITY_SCORE,
      microEarningsScore: BASELINE_REGIME_OUTPUT.microEarningsScore,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });

    expect(rows).toHaveLength(10);

    for (const row of rows) {
      expect(row.modelStance).toBe(row.asset.defaultTactical);
      expect(row.hasIndicatorOverrides).toBe(false);
    }

    const sgEq = rows.find((r) => r.asset.id === 'eq-sg')!;
    expect(sgEq.modelStance).toBe(2);
    expect(sgEq.compositeScore).toBeLessThanOrEqual(0.35);
    expect(
      sgEq.factorBreakdowns.fundamentals.indicators.every((i) => !i.isOverridden)
    ).toBe(true);

    const usEq = rows.find((r) => r.asset.id === 'eq-us')!;
    expect(usEq.modelStance).toBe(2);
    expect(usEq.effectiveStance).toBe(4);
    expect(usEq.isOverridden).toBe(true);
    expect(usEq.overrideDelta).toBe(2);

    // Pure OAS + live -2.72% multiplicative USD hedge + post-FOMC RORO drag keep IG and PC at Neutral (2)
    expect(rows.find((r) => r.asset.id === 'cr-ig')!.modelStance).toBe(2);
    expect(rows.find((r) => r.asset.id === 'pc-sdl')!.modelStance).toBe(2);
  });

  it('dynamically updates foreign credit carry factor when Pillar 4 SOFR OIS shifts', () => {
    const baseFx = computeFxHedgeState(DEFAULT_FX);
    const highSofrFx = computeFxHedgeState(DEFAULT_FX, undefined, '1Y', {
      'sofr-1m': 5.78,
      'sofr-3m': 5.74,
      'sofr-6m': 5.68,
      'sofr-1y': 5.6,
    });
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: baseFx,
      scenarioMetrics,
    });
    const stressedRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: highSofrFx,
      scenarioMetrics,
    });

    const baseIg = baseRows.find((r) => r.asset.id === 'cr-ig')!;
    const stressedIg = stressedRows.find((r) => r.asset.id === 'cr-ig')!;
    expect(stressedIg.factors.fundamentals).toBeLessThan(baseIg.factors.fundamentals);
    expect(stressedIg.hedgedYield!.pickupVsSg10yBps).toBeLessThan(
      baseIg.hedgedYield!.pickupVsSg10yBps
    );
  });

  it('dynamically wires Pillar 2B RORO Appetite into T_Momentum (centered at 50 neutral & regime-conditional for Gov Rates)', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const neutralRoroRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: 65,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: NEUTRAL_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    // Strictly neutral RORO (50) yields zero RORO shift for every asset
    for (const row of neutralRoroRows) {
      expect(row.factorBreakdowns.momentum.roroOverlay?.baselineRoroScore).toBe(50);
      expect(row.factorBreakdowns.momentum.roroOverlay?.shift).toBe(0);
    }

    const riskOffDisinflRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: 65,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: 18,
      fxState,
      scenarioMetrics,
    });
    const riskOnDisinflRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: 65,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: 84,
      fxState,
      scenarioMetrics,
    });

    const baseUs = neutralRoroRows.find((r) => r.asset.id === 'eq-us')!;
    const offUs = riskOffDisinflRows.find((r) => r.asset.id === 'eq-us')!;
    const onUs = riskOnDisinflRows.find((r) => r.asset.id === 'eq-us')!;
    expect(offUs.factors.momentum).toBeLessThan(baseUs.factors.momentum);
    expect(onUs.factors.momentum).toBeGreaterThan(baseUs.factors.momentum);

    // In disinflation (inflationPolicyScore >= 50), defensive SG 10Y SGS moves inversely with RORO appetite
    const baseSgGov = neutralRoroRows.find((r) => r.asset.id === 'fi-sg')!;
    const offSgGov = riskOffDisinflRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(offSgGov.factors.momentum).toBeGreaterThan(baseSgGov.factors.momentum);

    // In an inflation shock (inflationPolicyScore <= 20), stock-bond correlation flips so Risk-Off penalizes Long Govies
    const riskOffInflShockRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: 12,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: 18,
      fxState,
      scenarioMetrics,
    });
    const inflShockSgGov = riskOffInflShockRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(inflShockSgGov.factors.momentum).toBeLessThan(baseSgGov.factors.momentum);
  });

  it('validates all 32 editable Pillar 3 indicators (+4 live-derived) and factor weights summing to 1.0 per asset', () => {
    expect(HOUSE_VIEW_INDICATORS).toHaveLength(32);

    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );
    const rows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });

    for (const def of HOUSE_VIEW_INDICATORS) {
      expect(def.std10Y).toBeGreaterThan(0);
      expect(def.currentValue).toBeGreaterThanOrEqual(def.min);
      expect(def.currentValue).toBeLessThanOrEqual(def.max);
    }

    const factors: HouseViewFactorKey[] = ['fundamentals', 'valuation', 'momentum'];
    for (const row of rows) {
      for (const fKey of factors) {
        const weightSum = row.factorBreakdowns[fKey].indicators.reduce(
          (acc, ind) => acc + ind.weight,
          0
        );
        expect(weightSum).toBeCloseTo(1.0, 5);
      }
    }

    // All 4 equity sleeves standardize on 200D SMA; eq-sg cleanly separates F (EPS/Cycle) from V (P/E + Div Spread)
    const sgEq = rows.find((r) => r.asset.id === 'eq-sg')!;
    expect(sgEq.factorBreakdowns.momentum.indicators[0].id).toBe('sg-sti-200d');
    expect(sgEq.factorBreakdowns.fundamentals.indicators.map((i) => i.id)).toEqual([
      'sg-sti-ntm-eps',
      'sg-apac-eps-derived',
    ]);
    expect(sgEq.factorBreakdowns.valuation.indicators.map((i) => i.id)).toEqual([
      'sg-sti-pe',
      'sg-sti-div-yield',
    ]);
    const asiaEq = rows.find((r) => r.asset.id === 'eq-asia')!;
    expect(asiaEq.factorBreakdowns.fundamentals.indicators).toHaveLength(2);
    expect(asiaEq.factorBreakdowns.fundamentals.indicators.map((i) => i.id)).toEqual([
      'asia-ntm-eps',
      'asia-eps-rev',
    ]);
  });

  it('wires Pillar 1 Inflation & Policy and Liquidity scores live into M_Regime', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: BASELINE_INFLATION_POLICY_SCORE,
      liquidityRealRatesScore: BASELINE_LIQUIDITY_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    const stickyInflationRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: 8,
      liquidityRealRatesScore: 14,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });

    const baseUsGov = baseRows.find((r) => r.asset.id === 'fi-us')!;
    const shockedUsGov = stickyInflationRows.find((r) => r.asset.id === 'fi-us')!;
    expect(shockedUsGov.factors.macro).toBeLessThan(baseUsGov.factors.macro);
    expect(shockedUsGov.factorBreakdowns.macro.macroDrivers).toHaveLength(4);
  });

  it('uses symmetric 100% pure log-normal OAS in Valuation for IG and HY Credit (no yield double-counting) and live-derived US ERP', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    const yieldOnlyRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
      houseViewIndicatorOverrides: { 'ig-yield': 6.6 },
    });
    const spreadShockRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
      houseViewIndicatorOverrides: {
        'ig-oas': 160,
        'hy-oas': 600,
        'us10y-yield': 5.8,
      },
    });

    const baseIg = baseRows.find((r) => r.asset.id === 'cr-ig')!;
    const yieldShiftIg = yieldOnlyRows.find((r) => r.asset.id === 'cr-ig')!;
    const wideIg = spreadShockRows.find((r) => r.asset.id === 'cr-ig')!;

    // IG Valuation is strictly 100% pure log-normal OAS (no duplicate All-In Yield row)
    expect(baseIg.factorBreakdowns.valuation.indicators).toHaveLength(1);
    expect(baseIg.factorBreakdowns.valuation.indicators[0].id).toBe('ig-oas');
    expect(baseIg.factorBreakdowns.valuation.indicators[0].scale).toBe('log');
    // Changing ig-yield moves F only, NOT V
    expect(yieldShiftIg.factors.fundamentals).toBeGreaterThan(baseIg.factors.fundamentals);
    expect(yieldShiftIg.factors.valuation).toBe(baseIg.factors.valuation);
    // Widening ig-oas improves IG Valuation
    expect(wideIg.factors.valuation).toBeGreaterThan(baseIg.factors.valuation);

    // HY Valuation is symmetric 100% log-normal OAS
    const baseHy = baseRows.find((r) => r.asset.id === 'cr-hy')!;
    expect(baseHy.factorBreakdowns.valuation.indicators).toHaveLength(1);
    expect(baseHy.factorBreakdowns.valuation.indicators[0].scale).toBe('log');

    // Widening hy-oas automatically compresses pc-sdl's live-derived Illiquidity Premium (500 - 600 = -100 bps)
    const basePc = baseRows.find((r) => r.asset.id === 'pc-sdl')!;
    const wideHyPc = spreadShockRows.find((r) => r.asset.id === 'pc-sdl')!;
    const widePcValInd = wideHyPc.factorBreakdowns.valuation.indicators[0];
    expect(widePcValInd.id).toBe('pc-illiq-prem-derived');
    expect(widePcValInd.evaluatedValue).toBe(-100);
    expect(wideHyPc.factors.valuation).toBeLessThan(0);
    expect(wideHyPc.factors.valuation).toBeLessThan(basePc.factors.valuation);

    // Raising US 10Y compresses derived US Equity Risk Premium -> lowers eq-us Valuation
    const baseUsEq = baseRows.find((r) => r.asset.id === 'eq-us')!;
    const highRateUsEq = spreadShockRows.find((r) => r.asset.id === 'eq-us')!;
    expect(highRateUsEq.factors.valuation).toBeLessThan(baseUsEq.factors.valuation);
  });

  it('derives SG 10Y Real Yield live from sg10y-yield minus Pillar 1 sg-core-cpi', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      sgCoreCpiPct: 1.9,
      fxState,
      scenarioMetrics,
    });
    const highCpiRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      sgCoreCpiPct: 3.4,
      fxState,
      scenarioMetrics,
    });

    const baseSg = baseRows.find((r) => r.asset.id === 'fi-sg')!;
    const highCpiSg = highCpiRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(baseSg.factorBreakdowns.valuation.indicators[0].id).toBe(
      'sg10y-real-yield-derived'
    );
    expect(baseSg.factorBreakdowns.valuation.indicators[0].evaluatedValue).toBeCloseTo(
      0.28,
      2
    );
    expect(highCpiSg.factorBreakdowns.valuation.indicators[0].evaluatedValue).toBeCloseTo(
      -1.22,
      2
    );
    expect(highCpiSg.factors.valuation).toBeLessThan(baseSg.factors.valuation);
  });

  it('models Senior Direct Lending as floating-rate (SOFR + 500 bps) with Loan/BDC 200D trend and reacts to Borrower ICR stress', () => {
    const baseFx = computeFxHedgeState(DEFAULT_FX);
    // +157 bps SOFR OIS shift above live Dec 2026 curve (4.19 -> 5.76) lifts spotSofrPct from 3.93% to 5.50%
    const highSofrFx = computeFxHedgeState(DEFAULT_FX, undefined, '1Y', {
      'sofr-1m': 5.76,
      'sofr-3m': 5.85,
      'sofr-6m': 5.95,
      'sofr-1y': 6.08,
    });
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: baseFx,
      scenarioMetrics,
    });
    const highSofrRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: highSofrFx,
      scenarioMetrics,
    });

    const basePc = baseRows.find((r) => r.asset.id === 'pc-sdl')!;
    const highSofrPc = highSofrRows.find((r) => r.asset.id === 'pc-sdl')!;
    // Tenor-matched floating 1Y SOFR (4.49% + 500 bps = 9.49%; shocked 1Y SOFR 6.08% + 500 bps = 11.08%)
    expect(basePc.effectiveLocalYield).toBeCloseTo(9.49, 2);
    expect(highSofrPc.effectiveLocalYield).toBeCloseTo(11.08, 2);
    expect(highSofrPc.hedgedYield!.hedgedYieldPct).toBeGreaterThan(6.3);
    expect(basePc.factorBreakdowns.momentum.indicators[0].id).toBe('pc-loan-200d');

    // Borrower ICR compression + spread tightening degrades Fundamentals & downgrades stance
    const stressedRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: baseFx,
      scenarioMetrics,
      houseViewIndicatorOverrides: { 'pc-icr': 1.15, 'pc-spread-sofr': 410 },
    });
    const stressedPc = stressedRows.find((r) => r.asset.id === 'pc-sdl')!;
    expect(stressedPc.factors.fundamentals).toBeLessThan(basePc.factors.fundamentals);
    expect(stressedPc.modelStance).toBeLessThan(basePc.modelStance);
  });

  it('computes portfolio Active-Tilt Balance KPI across balanced, net OW, and net UW allocations', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    // At live Dec 11, 2026 OIS (-2.72% USD hedge) & post-FOMC RORO drag, baseline has 0 OW vs -1 UW (fi-au) -> Balanced / Self-Funded
    const baseTilt = computeActiveTiltSummary(baseRows);
    expect(baseTilt.owCount).toBe(0);
    expect(baseTilt.owDots).toBe(0);
    expect(baseTilt.uwCount).toBe(1);
    expect(baseTilt.uwDots).toBe(1);
    expect(baseTilt.netTiltDots).toBe(-1);
    expect(baseTilt.statusLabel).toBe('Balanced / Self-Funded');
    expect(baseTilt.tone).toBe('emerald');

    // Net OW (Fund from Cash) when CIO overrides 3 sleeves to OW -> +3 OW vs -1 UW = +2 net
    const netOwRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {
        'eq-us': { tacticalOverride: 3, strategic: 'OW', driver: 'd', mom: 'up' },
        'cr-ig': { tacticalOverride: 3, strategic: 'OW', driver: 'd', mom: 'up' },
        'pc-sdl': { tacticalOverride: 3, strategic: 'OW', driver: 'd', mom: 'up' },
      },
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    const netOwTilt = computeActiveTiltSummary(netOwRows);
    expect(netOwTilt.netTiltDots).toBe(2);
    expect(netOwTilt.statusLabel).toBe('Net +2 OW (Fund from Cash)');
    expect(netOwTilt.tone).toBe('amber');

    // Defensive / Cash Build when multiple sleeves are UW
    const defensiveRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {
        'eq-us': { tacticalOverride: 0, strategic: 'OW', driver: 'd', mom: 'down' },
        'eq-asia': { tacticalOverride: 1, strategic: 'OW', driver: 'd', mom: 'down' },
        'cr-ig': { tacticalOverride: 1, strategic: 'OW', driver: 'd', mom: 'down' },
        'pc-sdl': { tacticalOverride: 2, strategic: 'OW', driver: 'd', mom: 'flat' },
      },
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    const defensiveTilt = computeActiveTiltSummary(defensiveRows);
    expect(defensiveTilt.netTiltDots).toBeLessThanOrEqual(-2);
    expect(defensiveTilt.statusLabel).toContain('Defensive / Cash Build');
    expect(defensiveTilt.tone).toBe('blue');
  });

  it('parses JSON and CSV Pillar 3 indicator snapshots with strict finite validation (rejecting null/empty/booleans) and bounds clamping', () => {
    expect(parseStrictFiniteNumber(null)).toBeNull();
    expect(parseStrictFiniteNumber('')).toBeNull();
    expect(parseStrictFiniteNumber('   ')).toBeNull();
    expect(parseStrictFiniteNumber(false)).toBeNull();
    expect(parseStrictFiniteNumber(true)).toBeNull();
    expect(parseStrictFiniteNumber(Number.NaN)).toBeNull();
    expect(parseStrictFiniteNumber('16.5')).toBe(16.5);

    const fromJson = parseImportedHouseViewPayload(
      JSON.stringify({
        indicators: {
          'us-fwd-pe': 15.5,
          'ig-oas': 999,
          'hy-oas': null,
          'pc-icr': '',
          'sg-sti-pe': false,
          unknown_key: 42,
        },
      })
    );
    expect(fromJson.error).toBeNull();
    expect(fromJson.matchedCount).toBe(2);
    expect(fromJson.values['us-fwd-pe']).toBe(15.5);
    expect(fromJson.values['ig-oas']).toBe(320); // clamped to max
    expect(fromJson.values['hy-oas']).toBeUndefined();
    expect(fromJson.values['pc-icr']).toBeUndefined();
    expect(fromJson.values['sg-sti-pe']).toBeUndefined();
    expect(fromJson.unknownKeys).toEqual(['unknown_key']);

    const fromCsv = parseImportedHouseViewPayload(
      'id,value\npc-icr,1.35\nhy-oas,480\nus-fwd-pe,\nig-oas,   '
    );
    expect(fromCsv.error).toBeNull();
    expect(fromCsv.matchedCount).toBe(2);
    expect(fromCsv.values['pc-icr']).toBe(1.35);
    expect(fromCsv.values['hy-oas']).toBe(480);
    expect(fromCsv.values['us-fwd-pe']).toBeUndefined();
    expect(fromCsv.values['ig-oas']).toBeUndefined();

    const invalid = parseImportedHouseViewPayload('{broken');
    expect(invalid.error).not.toBeNull();
  });

  it('applies credit EDL haircut, PC covenant-breach penalty, and crisis value-trap weighting in 2008 GFC meltdown (P0-2)', () => {
    const gfcFx = computeFxHedgeState(DEFAULT_FX, 2.15, '1Y', {
      'sofr-1y': 0.5,
      'sora-1y': 0.4,
      'rba-1y': 4.25,
      'usd-basis-1y': -60,
      'aud-basis-1y': -45,
    });
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const gfcRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 12,
      inflationPolicyScore: 85,
      liquidityRealRatesScore: 15,
      microEarningsScore: 10,
      crisisScore: 100,
      roroScore: 1,
      sgCoreCpiPct: 0.8,
      fxState: gfcFx,
      scenarioMetrics,
      houseViewIndicatorOverrides: {
        'sg-sti-div-yield': 6.2,
        'sg-sti-pe': 8.5,
        'sg-sti-200d': -20,
        'asia-ntm-eps': -15,
        'asia-eps-rev': -22,
        'ig-yield': 8.2,
        'ig-oas': 320,
        'ig-oas-3m': 120,
        'hy-yield': 14.0,
        'hy-oas': 1650,
        'hy-oas-3m': 350,
        'pc-spread-sofr': 800,
        'pc-icr': 0.9,
        'pc-loan-200d': -20,
      },
    });

    const crHy = gfcRows.find((r) => r.asset.id === 'cr-hy')!;
    const crIg = gfcRows.find((r) => r.asset.id === 'cr-ig')!;
    const pcSdl = gfcRows.find((r) => r.asset.id === 'pc-sdl')!;
    const eqSg = gfcRows.find((r) => r.asset.id === 'eq-sg')!;

    expect(crHy.modelStance).toBeLessThanOrEqual(1);
    expect(crHy.factors.fundamentals).toBeLessThan(0);
    expect(crHy.weightRegime).toBe('crisis-value-trap');
    expect(crHy.dynamicSubLabel).toBe('US / Global HY (OAS 1650 bps)');

    expect(crIg.modelStance).toBeLessThanOrEqual(1);
    expect(crIg.factors.fundamentals).toBeLessThan(0);
    expect(crIg.dynamicSubLabel).toBe('US / Global IG (OAS 320 bps)');

    // Covenant-breach ICR (0.90x) overrides wide 800 bps spread so PC F_Carry turns deeply negative
    expect(pcSdl.factors.fundamentals).toBeLessThan(-1.0);
    expect(pcSdl.modelStance).toBe(0);
    expect(pcSdl.dynamicSubLabel).toBe('Floating Rate (SOFR + 800 bps)');

    // Singapore STI breaks out of the GFC dividend-yield trap
    expect(eqSg.modelStance).toBeLessThanOrEqual(1);
  });

  it('penalizes Long Govies in 2022 Stagflation (P0-4) and rewards eq-sg in 2017 Goldilocks (P0-3)', () => {
    const stagFx = computeFxHedgeState(DEFAULT_FX, 3.45, '1Y', {
      'sofr-1y': 3.05,
      'sora-1y': 2.1,
      'rba-1y': 2.35,
      'usd-basis-1y': -15,
      'aud-basis-1y': -10,
    });
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const stagRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 38,
      inflationPolicyScore: 12,
      liquidityRealRatesScore: 22,
      crisisScore: 65,
      roroScore: 6,
      sgCoreCpiPct: 5.3,
      fxState: stagFx,
      scenarioMetrics,
      houseViewIndicatorOverrides: {
        'us10y-yield': 3.83,
        'us10y-real-tips': 1.6,
        'us10y-3m-chg': 85,
        'sg10y-yield': 3.45,
        'sg10y-3m-chg': 55,
        'au10y-yield': 3.9,
        'au10y-real-yield': 0.6,
        'au10y-3m-chg': 65,
      },
    });
    for (const id of ['fi-us', 'fi-sg', 'fi-au']) {
      const row = stagRows.find((r) => r.asset.id === id)!;
      expect(row.modelStance).toBeLessThanOrEqual(2);
      expect(row.compositeScore).toBeLessThan(0);
    }

    // 2017 Goldilocks: eq-sg reaches OW (>= 3) instead of Neutral
    const goldiRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 72,
      inflationPolicyScore: 68,
      liquidityRealRatesScore: 70,
      microEarningsScore: 76,
      crisisScore: 4,
      roroScore: 86,
      sgCoreCpiPct: 1.5,
      fxState: computeFxHedgeState(DEFAULT_FX, 2.1),
      scenarioMetrics,
      houseViewIndicatorOverrides: {
        'asia-ntm-eps': 15.0,
        'asia-eps-rev': 8.0,
        'sg-sti-div-yield': 3.8,
        'sg-sti-pe': 13.5,
        'sg-sti-200d': 6.5,
        'sg10y-yield': 2.1,
      },
    });
    const goldiSg = goldiRows.find((r) => r.asset.id === 'eq-sg')!;
    expect(goldiSg.modelStance).toBeGreaterThanOrEqual(3);
  });

  it('tracks isPinned even when manual override converges to modelStance (P1-10) and clamps out-of-range sg10y-yield (P1-8)', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const rows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {
        'eq-us': {
          tacticalOverride: 2, // matches baseline modelStance (2)
          strategic: 'OW',
          driver: 'Pinned at Neutral',
          mom: 'flat',
        },
      },
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      inflationPolicyScore: BASELINE_INFLATION_POLICY_SCORE,
      liquidityRealRatesScore: BASELINE_LIQUIDITY_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
      houseViewIndicatorOverrides: { 'sg10y-yield': 8.0 },
    });

    const usEq = rows.find((r) => r.asset.id === 'eq-us')!;
    expect(usEq.isPinned).toBe(true);
    expect(usEq.isOverridden).toBe(false);
    expect(usEq.effectiveStance).toBe(2);

    // Out-of-range sg10y-yield=8.0 is clamped to max=5.0 inside computeHouseViewRows
    const fiSg = rows.find((r) => r.asset.id === 'fi-sg')!;
    expect(fiSg.factorBreakdowns.fundamentals.indicators[0].value).toBe(5.0);
    expect(fiSg.hedgedYield?.hedgedYieldPct).toBeCloseTo(5.0, 2);
  });
});
