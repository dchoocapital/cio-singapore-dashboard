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
  NEUTRAL_STRESS_SCORE,
  parseImportedHouseViewPayload,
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

  it('maps 4-factor composite scores to exact 5-dot boundaries', () => {
    expect(mapScoreToFiveDot(-1.01)).toBe(0);
    expect(mapScoreToFiveDot(-1.0)).toBe(1);
    expect(mapScoreToFiveDot(-0.36)).toBe(1);
    expect(mapScoreToFiveDot(-0.35)).toBe(2);
    expect(mapScoreToFiveDot(0.0)).toBe(2);
    expect(mapScoreToFiveDot(0.35)).toBe(2);
    expect(mapScoreToFiveDot(0.36)).toBe(3);
    expect(mapScoreToFiveDot(1.0)).toBe(3);
    expect(mapScoreToFiveDot(1.01)).toBe(4);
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

  it('aligns baseline 4-factor model stances with Dec 5, 2026 quantitative defaults and tracks CIO overrides separately', () => {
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
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });

    expect(rows).toHaveLength(10);

    for (const row of rows) {
      expect(row.modelStance).toBe(row.asset.defaultTactical);
    }

    const usEq = rows.find((r) => r.asset.id === 'eq-us')!;
    expect(usEq.modelStance).toBe(2);
    expect(usEq.effectiveStance).toBe(4);
    expect(usEq.isOverridden).toBe(true);
    expect(usEq.overrideDelta).toBe(2);

    // Pure OAS + live -2.75% multiplicative USD hedge moderate IG to Neutral (2) while PC stays OW (3)
    expect(rows.find((r) => r.asset.id === 'cr-ig')!.modelStance).toBe(2);
    expect(rows.find((r) => r.asset.id === 'pc-sdl')!.modelStance).toBe(3);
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

  it('dynamically wires Pillar 2B RORO Appetite into T_Momentum (pro-cyclical vs safe-haven)', () => {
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
    const riskOffRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: 18,
      fxState,
      scenarioMetrics,
    });
    const riskOnRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: BASELINE_GROWTH_SCORE,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: 84,
      fxState,
      scenarioMetrics,
    });

    const baseUs = baseRows.find((r) => r.asset.id === 'eq-us')!;
    const offUs = riskOffRows.find((r) => r.asset.id === 'eq-us')!;
    const onUs = riskOnRows.find((r) => r.asset.id === 'eq-us')!;
    expect(offUs.factors.momentum).toBeLessThan(baseUs.factors.momentum);
    expect(onUs.factors.momentum).toBeGreaterThan(baseUs.factors.momentum);

    // Defensive SG 10Y SGS moves inversely with RORO appetite
    const baseSgGov = baseRows.find((r) => r.asset.id === 'fi-sg')!;
    const offSgGov = riskOffRows.find((r) => r.asset.id === 'fi-sg')!;
    expect(offSgGov.factors.momentum).toBeGreaterThan(baseSgGov.factors.momentum);
  });

  it('validates all 31 editable Pillar 3 indicators (+3 live-derived) and factor weights summing to 1.0 per asset', () => {
    expect(HOUSE_VIEW_INDICATORS).toHaveLength(31);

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

    // All 4 equity sleeves standardize on 200D SMA; Asia ex-JP mirrors US 60/40 EPS + Rev
    const sgEq = rows.find((r) => r.asset.id === 'eq-sg')!;
    expect(sgEq.factorBreakdowns.momentum.indicators[0].id).toBe('sg-sti-200d');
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
      0.33,
      2
    );
    expect(highCpiSg.factorBreakdowns.valuation.indicators[0].evaluatedValue).toBeCloseTo(
      -1.17,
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
    // Tenor-matched floating 1Y SOFR (4.51% + 500 bps = 9.51%; shocked 1Y SOFR 6.08% + 500 bps = 11.08%)
    expect(basePc.effectiveLocalYield).toBeCloseTo(9.51, 2);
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
    // At live Dec 2026 OIS (-2.75% USD hedge), baseline has +2 OW (eq-asia, pc-sdl) vs -1 UW (fi-au) -> Balanced / Self-Funded
    const baseTilt = computeActiveTiltSummary(baseRows);
    expect(baseTilt.owCount).toBe(2);
    expect(baseTilt.owDots).toBe(2);
    expect(baseTilt.uwCount).toBe(1);
    expect(baseTilt.uwDots).toBe(1);
    expect(baseTilt.netTiltDots).toBe(1);
    expect(baseTilt.statusLabel).toBe('Balanced / Self-Funded');
    expect(baseTilt.tone).toBe('emerald');

    // Net OW (Fund from Cash) when CIO overrides cr-ig to OW -> +3 OW vs -1 UW = +2 net
    const netOwRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {
        'cr-ig': { tacticalOverride: 3, strategic: 'OW', driver: 'd', mom: 'up' },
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

  it('parses JSON and CSV Pillar 3 indicator snapshots with bounds clamping and validation', () => {
    const fromJson = parseImportedHouseViewPayload(
      JSON.stringify({
        indicators: { 'us-fwd-pe': 15.5, 'ig-oas': 999, unknown_key: 42 },
      })
    );
    expect(fromJson.error).toBeNull();
    expect(fromJson.matchedCount).toBe(2);
    expect(fromJson.values['us-fwd-pe']).toBe(15.5);
    expect(fromJson.values['ig-oas']).toBe(320); // clamped to max
    expect(fromJson.unknownKeys).toEqual(['unknown_key']);

    const fromCsv = parseImportedHouseViewPayload('id,value\npc-icr,1.35\nhy-oas,480');
    expect(fromCsv.error).toBeNull();
    expect(fromCsv.values['pc-icr']).toBe(1.35);
    expect(fromCsv.values['hy-oas']).toBe(480);

    const invalid = parseImportedHouseViewPayload('{broken');
    expect(invalid.error).not.toBeNull();
  });
});
