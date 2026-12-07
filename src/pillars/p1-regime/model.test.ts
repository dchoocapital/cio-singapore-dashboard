import { describe, expect, it } from 'vitest';
import { DEFAULT_REGIME_ZSCORES } from '../../data/baselineDec2026';
import { REGIME_INDICATORS } from '../../data/regimeIndicatorsDec2026';
import {
  clampZ,
  classifyRegime,
  computeDiffusionScore,
  computeIndicatorZScore,
  computeRegimeFromIndicators,
  computeRegimeProbabilities,
  computeRegimeState,
  normalCdf,
  parseImportedIndicatorPayload,
} from './model';

describe('Pillar 1 — Macro & Micro Regime Model (16-Indicator Diffusion Engine)', () => {
  it('clamps Z-scores strictly within [-2.5, 2.5]', () => {
    expect(clampZ(5.2)).toBe(2.5);
    expect(clampZ(-4.8)).toBe(-2.5);
    expect(clampZ(0.41)).toBe(0.41);
  });

  it('computes accurate standard Normal CDF values', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 5);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 3);
  });

  it('keeps diffusion score strictly bounded within [0, 100]', () => {
    expect(computeDiffusionScore([{ z: 10, weight: 1 }])).toBeLessThanOrEqual(100);
    expect(computeDiffusionScore([{ z: 10, weight: 1 }])).toBeGreaterThanOrEqual(99);
    expect(computeDiffusionScore([{ z: -10, weight: 1 }])).toBeGreaterThanOrEqual(0);
    expect(computeDiffusionScore([{ z: -10, weight: 1 }])).toBeLessThanOrEqual(1);
    expect(computeDiffusionScore([{ z: 0, weight: 1 }])).toBe(50);
  });

  it('ensures indicator weights sum strictly to 1.0 within every sub-score', () => {
    const groups = ['growth', 'inflationPolicy', 'microEarnings', 'liquidityRealRates'] as const;
    for (const id of groups) {
      const subset = REGIME_INDICATORS.filter((d) => d.subScoreId === id);
      expect(subset).toHaveLength(4);
      const sum = subset.reduce((acc, item) => acc + item.weight, 0);
      expect(sum).toBeCloseTo(1.0, 6);
    }
  });

  it('applies economic polarity correctly when standardizing indicators', () => {
    const bullish = computeIndicatorZScore(56.0, 52.0, 4.0, 1);
    expect(bullish.rawZ).toBeCloseTo(1.0, 4);

    // Inverted indicator (e.g. Core PCE above mean -> negative policy comfort Z)
    const hotInflation = computeIndicatorZScore(3.6, 2.4, 1.2, -1);
    expect(hotInflation.rawZ).toBeCloseTo(-1.0, 4);
  });

  it('reproduces exact Dec 5, 2026 baseline sub-scores from the 16 actual indicators', () => {
    const out = computeRegimeFromIndicators();
    expect(out.macroGrowthScore).toBe(66);
    expect(out.inflationPolicyScore).toBe(38);
    expect(out.microEarningsScore).toBe(78);
    expect(out.liquidityRealRatesScore).toBe(44);
    expect(out.inflationPressureY).toBe(62);
    expect(out.activeRegime).toBe('Reflation / Late-Cycle');
    expect(out.hasOverrides).toBe(false);
    expect(out.baselinePoint).toEqual({ x: 66, y: 62 });
  });

  it('builds the 5-milestone 3Y -> 2Y -> 1Y -> 6M -> Today trajectory consistently', () => {
    const out = computeRegimeFromIndicators();
    expect(out.trajectory).toHaveLength(5);
    expect(out.trajectory.map((pt) => pt.id)).toEqual([
      '3y',
      '2y',
      '1y',
      '6m',
      'today',
    ]);
    // 3Y Ago (Dec '23) exits post-hike Stagflation, 2Y Ago (Dec '24) enters Goldilocks, Today in Reflation
    expect(out.trajectory[0].regime).toBe('Stagflation');
    expect(out.trajectory[1].regime).toBe('Goldilocks');
    expect(out.trajectory[4].regime).toBe('Reflation / Late-Cycle');
    expect(out.trajectory[4].x).toBe(66);
    expect(out.trajectory[4].y).toBe(62);
  });

  it('produces soft regime probabilities that always sum strictly to 100%', () => {
    const base = computeRegimeFromIndicators();
    const p = base.regimeProbabilities;
    expect(p.reflation + p.goldilocks + p.stagflation + p.slowdown).toBe(100);
    expect(p.reflation).toBeGreaterThan(p.goldilocks);
    expect(p.reflation).toBeGreaterThan(p.stagflation);

    const neutral = computeRegimeProbabilities(0, 0);
    expect(
      neutral.reflation + neutral.goldilocks + neutral.stagflation + neutral.slowdown
    ).toBe(100);
    expect(neutral.goldilocks).toBe(25);
  });

  it('reacts deterministically to What-If indicator shocks while keeping Dec 5 baseline ghost intact', () => {
    // Disinflation shock: US Core PCE drops to 2.0%, policy bias shifts to -90 bps cuts
    const disinflation = computeRegimeFromIndicators({
      'us-core-pce': 2.0,
      'policy-bias': -90,
    });
    expect(disinflation.hasOverrides).toBe(true);
    expect(disinflation.overrideCount).toBe(2);
    expect(disinflation.inflationPolicyScore).toBeGreaterThan(55);
    expect(disinflation.inflationPressureY).toBeLessThan(45);
    expect(disinflation.activeRegime).toBe('Goldilocks');
    expect(disinflation.baselinePoint).toEqual({ x: 66, y: 62 });

    // Growth recession shock: US PMI drops to 44, SG GDP to -1.0%
    const stagflation = computeRegimeFromIndicators({
      'us-pmi': 44.0,
      'sg-gdp': -1.0,
      'asia-pmi': 46.0,
    });
    expect(stagflation.macroGrowthScore).toBeLessThan(45);
    expect(stagflation.activeRegime).toBe('Stagflation');
  });

  it('parses both JSON (flat and nested) and CSV indicator import payloads', () => {
    const flatJson = parseImportedIndicatorPayload('{"us-pmi": 51.2, "us-core-pce": 2.4}');
    expect(flatJson.error).toBeNull();
    expect(flatJson.matchedCount).toBe(2);
    expect(flatJson.values).toEqual({ 'us-pmi': 51.2, 'us-core-pce': 2.4 });

    const nestedJson = parseImportedIndicatorPayload(
      JSON.stringify({ asOf: '2026-12-07', indicators: { 'sg-sora': 1.85 } })
    );
    expect(nestedJson.error).toBeNull();
    expect(nestedJson.values['sg-sora']).toBe(1.85);

    const csv = parseImportedIndicatorPayload('id,value\nus-pmi,49.5\npolicy-bias,-45\nunknown-id,10');
    expect(csv.error).toBeNull();
    expect(csv.matchedCount).toBe(2);
    expect(csv.unknownKeys).toEqual(['unknown-id']);
    expect(csv.values).toEqual({ 'us-pmi': 49.5, 'policy-bias': -45 });

    const invalid = parseImportedIndicatorPayload('{bad json');
    expect(invalid.error).toBeTruthy();
  });

  it('preserves legacy computeRegimeState compatibility and classifies all 4 quadrants', () => {
    const out = computeRegimeState(DEFAULT_REGIME_ZSCORES);
    expect(out.macroGrowthScore).toBe(66);
    expect(out.inflationPolicyScore).toBe(38);
    expect(out.activeRegime).toBe('Reflation / Late-Cycle');

    expect(classifyRegime(65, 35).label).toBe('Goldilocks');
    expect(classifyRegime(65, 65).label).toBe('Reflation / Late-Cycle');
    expect(classifyRegime(35, 65).label).toBe('Stagflation');
    expect(classifyRegime(35, 35).label).toBe('Slowdown');
  });
});
