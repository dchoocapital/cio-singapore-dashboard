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
  BASELINE_CRISIS_SCORE,
  BASELINE_RORO_SCORE,
} from '../p2-risk-gauge/model';
import { computeFxHedgeState } from '../p4-fx-hedge/model';
import { computeScenarioMetrics } from '../p5-scenarios/model';
import {
  computeFourFactorScore,
  computeHouseViewRows,
  FACTOR_WEIGHTS,
  mapScoreToFiveDot,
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

  it('aligns baseline 4-factor model stances with Dec 5, 2026 legacy stances and tracks CIO overrides separately', () => {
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
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });

    expect(rows).toHaveLength(10);

    // Every non-overridden asset baseline matches its Dec 5 legacy tactical stance
    for (const row of rows) {
      expect(row.modelStance).toBe(row.asset.defaultTactical);
    }

    const usEq = rows.find((r) => r.asset.id === 'eq-us')!;
    expect(usEq.modelStance).toBe(3);
    expect(usEq.effectiveStance).toBe(4);
    expect(usEq.isOverridden).toBe(true);
    expect(usEq.overrideDelta).toBe(1);
  });

  it('dynamically updates foreign credit carry factor when Pillar 4 SOFR shifts', () => {
    const baseFx = computeFxHedgeState(DEFAULT_FX);
    const highSofrFx = computeFxHedgeState({ ...DEFAULT_FX, sofr: 5.8 });
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: baseFx,
      scenarioMetrics,
    });
    const stressedRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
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
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    const riskOffRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: 18,
      fxState,
      scenarioMetrics,
    });
    const riskOnRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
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

  it('validates all 32 observable Pillar 3 indicators and factor weights summing to 1.0 per asset', () => {
    expect(HOUSE_VIEW_INDICATORS).toHaveLength(32);

    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );
    const rows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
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
      macroGrowthScore: 66,
      inflationPolicyScore: 38,
      liquidityRealRatesScore: 44,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    const stickyInflationRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      inflationPolicyScore: 12,
      liquidityRealRatesScore: 22,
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

  it('applies Option A Split V (70% All-In Yield / 30% Credit OAS) for IG Credit and live-derived US ERP', () => {
    const fxState = computeFxHedgeState(DEFAULT_FX);
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
    });
    const shockedRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState,
      scenarioMetrics,
      houseViewIndicatorOverrides: {
        'ig-oas': 160,
        'us10y-yield': 5.8,
      },
    });

    const baseIg = baseRows.find((r) => r.asset.id === 'cr-ig')!;
    const wideIg = shockedRows.find((r) => r.asset.id === 'cr-ig')!;
    expect(baseIg.factorBreakdowns.valuation.indicators).toHaveLength(2);
    expect(wideIg.factors.valuation).toBeGreaterThan(baseIg.factors.valuation);

    // Raising US 10Y compresses derived US Equity Risk Premium -> lowers eq-us Valuation
    const baseUsEq = baseRows.find((r) => r.asset.id === 'eq-us')!;
    const highRateUsEq = shockedRows.find((r) => r.asset.id === 'eq-us')!;
    expect(highRateUsEq.factors.valuation).toBeLessThan(baseUsEq.factors.valuation);
  });

  it('models Senior Direct Lending as floating-rate (SOFR + 500 bps) and reacts to Borrower ICR stress', () => {
    const baseFx = computeFxHedgeState(DEFAULT_FX);
    const highSofrFx = computeFxHedgeState({ ...DEFAULT_FX, sofr: 5.5 });
    const scenarioMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );

    const baseRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: baseFx,
      scenarioMetrics,
    });
    const highSofrRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: highSofrFx,
      scenarioMetrics,
    });

    const basePc = baseRows.find((r) => r.asset.id === 'pc-sdl')!;
    const highSofrPc = highSofrRows.find((r) => r.asset.id === 'pc-sdl')!;
    expect(basePc.effectiveLocalYield).toBeCloseTo(8.93, 2);
    expect(highSofrPc.effectiveLocalYield).toBeCloseTo(10.5, 2);
    // Floating SOFR+500 coupon offsets USD/SGD forward points, preserving SGD-hedged yield
    expect(highSofrPc.hedgedYield!.hedgedYieldPct).toBeGreaterThan(6.5);

    // Borrower ICR compression degrades Direct Lending Fundamentals & downgrades stance
    const stressedIcrRows = computeHouseViewRows({
      assets: BASELINE_ASSETS,
      overrides: {},
      macroGrowthScore: 66,
      crisisScore: BASELINE_CRISIS_SCORE,
      roroScore: BASELINE_RORO_SCORE,
      fxState: baseFx,
      scenarioMetrics,
      houseViewIndicatorOverrides: { 'pc-icr': 1.15 },
    });
    const stressedPc = stressedIcrRows.find((r) => r.asset.id === 'pc-sdl')!;
    expect(stressedPc.factors.fundamentals).toBeLessThan(basePc.factors.fundamentals);
    expect(stressedPc.modelStance).toBeLessThan(basePc.modelStance);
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
