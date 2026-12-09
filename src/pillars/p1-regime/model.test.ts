import { describe, expect, it } from 'vitest';
import { DEFAULT_REGIME_ZSCORES } from '../../data/baselineDec2026';
import {
  REGIME_HISTORICAL_ANCHORS,
  REGIME_INDICATORS,
} from '../../data/regimeIndicatorsDec2026';
import {
  BASELINE_GROWTH_SCORE,
  BASELINE_INFLATION_POLICY_SCORE,
  BASELINE_LIQUIDITY_SCORE,
  BASELINE_REGIME_OUTPUT,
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

describe('Pillar 1 — Macro & Micro Regime Model (Upgraded 16-Indicator Structural Engine)', () => {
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

  it('validates all 16 institutional indicators with weights summing to 1.0 per sub-score', () => {
    expect(REGIME_INDICATORS).toHaveLength(16);
    const groups = ['growth', 'inflationPolicy', 'microEarnings', 'liquidityRealRates'] as const;
    for (const id of groups) {
      const subset = REGIME_INDICATORS.filter((d) => d.subScoreId === id);
      expect(subset).toHaveLength(4);
      const sum = subset.reduce((acc, item) => acc + item.weight, 0);
      expect(sum).toBeCloseTo(1.0, 6);
    }

    const hyDef = REGIME_INDICATORS.find((d) => d.id === 'us-hy-oas')!;
    expect(hyDef.scale).toBe('log');
    expect(REGIME_INDICATORS.find((d) => d.id === 'sg-sipmm-pmi')).toBeDefined();
    expect(REGIME_INDICATORS.find((d) => d.id === 'sp500-op-margin')).toBeDefined();
    expect(REGIME_INDICATORS.find((d) => d.id === 'broad-usd')).toBeDefined();
    expect(REGIME_INDICATORS.every((d) => d.anchorBasis.length > 0)).toBe(true);
  });

  it('applies linear and log-normal polarity-adjusted Z-scoring accurately (matching Pillar 2A)', () => {
    const bullish = computeIndicatorZScore(54.7, 51.5, 3.2, 1, 'linear');
    expect(bullish.rawZ).toBeCloseTo(1.0, 4);

    // Inverted inflation indicator against Fed 2.0% mandate
    const hotInflation = computeIndicatorZScore(2.9, 2.0, 0.9, -1, 'linear');
    expect(hotInflation.rawZ).toBeCloseTo(-1.0, 4);

    // Log-normal standardization on US HY OAS: polarity * ln(x / median) / sigma
    const hyTight = computeIndicatorZScore(368, 420, 0.35, -1, 'log');
    const expectedTight = -1 * (Math.log(368 / 420) / 0.35);
    expect(hyTight.rawZ).toBeCloseTo(expectedTight, 4);

    const hyWide = computeIndicatorZScore(840, 420, 0.35, -1, 'log');
    const expectedWide = -1 * (Math.log(840 / 420) / 0.35);
    expect(hyWide.rawZ).toBeCloseTo(expectedWide, 4);
    expect(hyWide.rawZ).toBeLessThan(-1.9);
  });

  it('computes calibrated Dec 5, 2026 baseline sub-scores and exports matching baseline constants', () => {
    const out = computeRegimeFromIndicators();
    expect(out.macroGrowthScore).toBe(71);
    expect(out.inflationPolicyScore).toBe(22);
    expect(out.microEarningsScore).toBe(77);
    expect(out.liquidityRealRatesScore).toBe(31);
    expect(out.inflationPressureY).toBe(78);
    expect(out.activeRegime).toBe('Reflation / Late-Cycle');
    expect(out.hasOverrides).toBe(false);
    expect(out.baselinePoint).toEqual({ x: 71, y: 78 });

    expect(BASELINE_GROWTH_SCORE).toBe(out.macroGrowthScore);
    expect(BASELINE_INFLATION_POLICY_SCORE).toBe(out.inflationPolicyScore);
    expect(BASELINE_LIQUIDITY_SCORE).toBe(out.liquidityRealRatesScore);
    expect(BASELINE_REGIME_OUTPUT.activeRegime).toBe('Reflation / Late-Cycle');
  });

  it('validates all 4 multi-cycle historical anchor episodes in their exact textbook quadrants', () => {
    const out = computeRegimeFromIndicators();
    expect(out.historicalAnchors).toHaveLength(4);
    expect(REGIME_HISTORICAL_ANCHORS).toHaveLength(4);

    const dec17 = out.historicalAnchors.find((a) => a.id === 'dec-2017')!;
    expect(dec17.regime).toBe('Goldilocks');
    expect(dec17.x).toBeGreaterThan(60);
    expect(dec17.y).toBeLessThan(45);

    const apr20 = out.historicalAnchors.find((a) => a.id === 'apr-2020')!;
    expect(apr20.regime).toBe('Slowdown');
    expect(apr20.x).toBeLessThan(15);
    expect(apr20.y).toBeLessThan(30);

    const jun21 = out.historicalAnchors.find((a) => a.id === 'jun-2021')!;
    expect(jun21.regime).toBe('Reflation / Late-Cycle');
    expect(jun21.x).toBeGreaterThan(75);
    expect(jun21.y).toBeGreaterThan(70);

    const oct22 = out.historicalAnchors.find((a) => a.id === 'oct-2022')!;
    expect(oct22.regime).toBe('Stagflation');
    expect(oct22.x).toBeLessThan(45);
    expect(oct22.y).toBeGreaterThan(80);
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
    // 3Y Ago (Dec '23) exits post-hike Stagflation, 2Y Ago (Dec '24) cools, Today in Reflation / Late-Cycle
    expect(out.trajectory[0].regime).toBe('Stagflation');
    expect(out.trajectory[1].y).toBeLessThan(out.trajectory[0].y);
    expect(out.trajectory[1].x).toBeGreaterThan(50);
    expect(out.trajectory[4].regime).toBe('Reflation / Late-Cycle');
    expect(out.trajectory[4].x).toBe(71);
    expect(out.trajectory[4].y).toBe(78);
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
    // Disinflation shock: US Core PCE drops to 1.8%, 3M SAAR to 1.6%, SG Core CPI to 1.4%
    const disinflation = computeRegimeFromIndicators({
      'us-core-pce': 1.8,
      'us-core-pce-3m': 1.6,
      'sg-core-cpi': 1.4,
    });
    expect(disinflation.hasOverrides).toBe(true);
    expect(disinflation.overrideCount).toBe(3);
    expect(disinflation.inflationPolicyScore).toBeGreaterThan(55);
    expect(disinflation.inflationPressureY).toBeLessThan(45);
    expect(disinflation.activeRegime).toBe('Goldilocks');
    expect(disinflation.baselinePoint).toEqual({ x: 71, y: 78 });

    // Growth recession shock: US PMI drops to 44, DM ex-US PMI to 45, SG SIPMM PMI to 48.0
    const stagflation = computeRegimeFromIndicators({
      'us-pmi': 44.0,
      'dm-ex-us-pmi': 45.0,
      'sg-sipmm-pmi': 48.0,
    });
    expect(stagflation.macroGrowthScore).toBeLessThan(40);
    expect(stagflation.activeRegime).toBe('Stagflation');
  });

  it('parses both JSON (flat and nested) and CSV indicator import payloads with new IDs', () => {
    const flatJson = parseImportedIndicatorPayload(
      '{"us-pmi": 51.2, "us-core-pce": 2.1, "broad-usd": 118.0}'
    );
    expect(flatJson.error).toBeNull();
    expect(flatJson.matchedCount).toBe(3);
    expect(flatJson.values).toEqual({
      'us-pmi': 51.2,
      'us-core-pce': 2.1,
      'broad-usd': 118.0,
    });

    const nestedJson = parseImportedIndicatorPayload(
      JSON.stringify({ asOf: '2026-12-09', indicators: { 'sg-sora': 1.85 } })
    );
    expect(nestedJson.error).toBeNull();
    expect(nestedJson.values['sg-sora']).toBe(1.85);

    const csv = parseImportedIndicatorPayload(
      'id,value\nus-pmi,49.5\nus-core-pce-3m,1.8\nunknown-id,10'
    );
    expect(csv.error).toBeNull();
    expect(csv.matchedCount).toBe(2);
    expect(csv.unknownKeys).toEqual(['unknown-id']);
    expect(csv.values).toEqual({ 'us-pmi': 49.5, 'us-core-pce-3m': 1.8 });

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
