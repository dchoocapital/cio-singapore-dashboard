import { describe, expect, it } from 'vitest';
import {
  BASELINE_ASSETS,
  DEFAULT_SCENARIO_PROBS,
} from '../../data/baselineDec2026';
import {
  computeExpectedReturn,
  computeScenarioMetrics,
  rebalanceScenarioProbabilities,
} from './model';

describe('Pillar 5 — 6-12M Forward Risk Scenarios Model', () => {
  it('always normalizes probabilities to sum to exactly 100% across arbitrary slider moves', () => {
    const s1 = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'downside', 60);
    expect(s1.downside).toBe(60);
    expect(s1.base + s1.upside + s1.downside).toBe(100);

    const s2 = rebalanceScenarioProbabilities(s1, 'upside', 100);
    expect(s2).toEqual({ base: 0, upside: 100, downside: 0 });
    expect(s2.base + s2.upside + s2.downside).toBe(100);

    // Moving down from 100% splits evenly across the other two zeroed branches
    const s3 = rebalanceScenarioProbabilities(s2, 'upside', 40);
    expect(s3.base + s3.upside + s3.downside).toBe(100);
    expect(s3.base).toBe(30);
    expect(s3.downside).toBe(30);

    // Out-of-range inputs are clamped safely
    const s4 = rebalanceScenarioProbabilities(DEFAULT_SCENARIO_PROBS, 'base', 150);
    expect(s4.base).toBe(100);
    expect(s4.base + s4.upside + s4.downside).toBe(100);
  });

  it('computes exact probability-weighted expected return E[R_i]', () => {
    const er = computeExpectedReturn(
      { base: 8.5, upside: 18.0, downside: -14.0 },
      { base: 55, upside: 20, downside: 25 }
    );
    // 0.55*8.5 + 0.20*18.0 + 0.25*(-14.0) = 4.675 + 3.6 - 3.5 = 4.775 -> 4.78
    expect(er).toBe(4.78);
  });

  it('emits signFlipped alert when downside stress flips expected return from positive to negative', () => {
    const baseMetrics = computeScenarioMetrics(
      BASELINE_ASSETS,
      DEFAULT_SCENARIO_PROBS
    );
    expect(baseMetrics['eq-us'].expectedReturnPct).toBeGreaterThan(0);
    expect(baseMetrics['eq-us'].signFlipped).toBe(false);

    const stressProbs = { base: 20, upside: 5, downside: 75 };
    const stressedMetrics = computeScenarioMetrics(BASELINE_ASSETS, stressProbs);

    expect(stressedMetrics['eq-us'].expectedReturnPct).toBeLessThan(0);
    expect(stressedMetrics['eq-us'].signFlipped).toBe(true);
    expect(stressedMetrics['eq-us'].signFlipDirection).toBe('positive-to-negative');

    // Defensive SG 10Y SGS stays positive even under 75% downside stress
    expect(stressedMetrics['fi-sg'].expectedReturnPct).toBeGreaterThan(0);
    expect(stressedMetrics['fi-sg'].signFlipped).toBe(false);
  });
});
