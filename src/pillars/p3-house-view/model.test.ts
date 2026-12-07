import { describe, expect, it } from 'vitest';
import {
  BASELINE_ASSETS,
  DEFAULT_FX,
  DEFAULT_SCENARIO_PROBS,
} from '../../data/baselineDec2026';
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
});
